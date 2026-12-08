/* eslint-disable no-tabs */
//   SyntaxError,
//   ValidationError,
//   AuthenticationError,
//   ForbiddenError,
//   UserInputError,
const Order = require('../../models/order')
const Rider = require('../../models/rider')
const Restaurant = require('../../models/restaurant')
const {
  pubsub,
  DISPATCH_ORDER,
  publishOrder,
  publishToAssignedRider,
  publishToZoneRiders,
  publishToUser
} = require('../../helpers/pubsub')
const { transformOrder, transformRider } = require('./merge')
const {
  sendNotificationToUser,
  sendNotificationToZoneRiders,
  sendNotificationToRider
} = require('../../helpers/notifications')
const { order_status } = require('../../helpers/enum')
const { requireRole, requireOrderAccess, ADMIN_ROLES } = require('../../helpers/guards')
const { recordAuditLog } = require('../../helpers/auditLog')
const {
  TERMINAL_STATUSES,
  assertValidStatusTransition,
  appendStatusHistory,
  settleDeliveredOrder
} = require('../../helpers/orderState')

module.exports = {
  Subscription: {
    subscriptionDispatcher: {
      subscribe: () => pubsub.asyncIterator(DISPATCH_ORDER)
    }
  },
  Query: {
    getActiveOrders: async(_, args, { req, res }) => {
      try {
        // Returns every active order platform-wide (customer name, phone,
        // delivery address) — admin dispatch console only, not a customer-
        // facing endpoint like orderDetails.
        requireRole(req, ADMIN_ROLES)
        const filters = {
          orderStatus: { $in: ['PENDING', 'ACCEPTED', 'PICKED', 'ASSIGNED'] }
        }
        if (args.restaurantId) {
          filters.restaurant = args.restaurantId
        }
        const orders = await Order.find(filters).sort({ createdAt: -1 })
        return orders.map(transformOrder)
      } catch (err) {
        throw err
      }
    },
    orderDetails: async(_, args, { req, res }) => {
      try {
        const order = await Order.findById(args.id)
        if (!order) throw new Error('Order does not exist')
        requireOrderAccess(req, order)
        return transformOrder(order)
      } catch (err) {
        throw err
      }
    },
    ridersByZone: async(_, args, { req, res }) => {
      try {
        requireRole(req, ADMIN_ROLES)
        const riders = await Rider.find({
          zone: args.id,
          isActive: true,
          available: true
        })
        return riders.map(transformRider)
      } catch (err) {
        throw err
      }
    }
  },
  Mutation: {
    updateStatus: async(_, args, { req }) => {
      console.log('updateStatuss', args.id, args.orderStatus)
      try {
        requireRole(req, ADMIN_ROLES)
        const order = await Order.findById(args.id)
        if (!order) throw new Error('Order not found')
        const oldStatus = order.orderStatus
        assertValidStatusTransition(oldStatus, args.orderStatus, {
          isPickedUp: order.isPickedUp,
          allowAdminSkip: true
        })
        const restaurant = await Restaurant.findById(order.restaurant)
        if (args.orderStatus === 'ACCEPTED') {
          order.completionTime = new Date(
            Date.now() + (restaurant?.deliveryTime || 30) * 60 * 1000
          )
          order.acceptedAt = new Date()
        }
        if (args.orderStatus === 'PICKED') {
          order.completionTime = new Date(Date.now() + 15 * 60 * 1000)
          order.pickedAt = new Date()
        }
        if (args.orderStatus === 'CANCELLED') {
          order.cancelledAt = new Date()
        }
        if (args.orderStatus === 'DELIVERED') {
          order.deliveredAt = new Date()
        }
        order.orderStatus = args.orderStatus
        appendStatusHistory(order, {
          status: args.orderStatus,
          actorType: req.userType,
          actorId: req.userId
        })
        const result = await order.save()
        if (args.orderStatus === 'DELIVERED') {
          await settleDeliveredOrder({ order: result })
        }
        const transformedOrder = await transformOrder(result)
        if (result.user) {
          sendNotificationToUser(result.user, result)
          publishToUser(result.user.toString(), transformedOrder, 'update')
        }
        publishOrder(transformedOrder)
        if (!order.isPickedUp) {
          if (args.orderStatus === 'ACCEPTED' && order.rider) {
            publishToAssignedRider(order.rider, transformedOrder, 'new')
            sendNotificationToRider(result.rider.toString(), transformedOrder)
          }
          if (args.orderStatus === 'ACCEPTED' && !order.rider) {
            publishToZoneRiders(order.zone.toString(), transformedOrder, 'new')
            sendNotificationToZoneRiders(
              order.zone.toString(),
              transformedOrder
            )
          }
          if (args.orderStatus === 'CANCELLED' && order.rider) {
            publishToAssignedRider(order.rider, transformedOrder, 'remove')
            sendNotificationToRider(result.rider.toString(), transformedOrder)
          }
        }
        await recordAuditLog({
          req,
          action: 'DISPATCH_UPDATE_STATUS',
          targetType: 'Order',
          targetId: order._id,
          changes: { oldStatus, newStatus: args.orderStatus }
        })
        return transformedOrder
      } catch (error) {
        console.log(error)
        throw error
      }
    },
    assignRider: async(_, args, { req }) => {
      console.log('assignRider', args.id, args.riderId)
      try {
        requireRole(req, ADMIN_ROLES)
        const order = await Order.findById(args.id)
        const rider = await Rider.findById(args.riderId)
        if (!order) throw new Error('Order does not exist')
        if (!rider) throw new Error('Rider does not exist')
        if (
          TERMINAL_STATUSES.has(order.orderStatus) ||
          order.orderStatus === 'PICKED'
        ) {
          throw new Error(
            `Cannot assign rider to an order in status ${order.orderStatus}`
          )
        }
        if (order.orderStatus !== 'ASSIGNED') {
          assertValidStatusTransition(order.orderStatus, order_status[6], {
            isPickedUp: order.isPickedUp,
            allowAdminSkip: true
          })
        }
        const previousRider = order.rider ? order.rider.toString() : null
        const currentTransformedOrder = await transformOrder(order)
        if (order.rider) {
          publishToAssignedRider(
            order.rider.toString(),
            currentTransformedOrder,
            'remove'
          )
          sendNotificationToRider(
            order.rider.toString(),
            currentTransformedOrder,
            `You were removed from Order ${currentTransformedOrder.orderId}`
          )
        }
        order.rider = args.riderId
        order.orderStatus = order_status[6]
        order.assignedAt = new Date()
        appendStatusHistory(order, {
          status: order_status[6],
          actorType: req.userType,
          actorId: req.userId,
          reason: previousRider
            ? `Reassigned rider to ${args.riderId}`
            : `Assigned rider ${args.riderId}`
        })
        const result = await order.save()
        const transformedOrder = await transformOrder(result)
        if (result.user) {
          sendNotificationToUser(result.user.toString(), transformedOrder)
        }
        publishToAssignedRider(args.riderId, transformedOrder, 'new')
        sendNotificationToRider(
          args.riderId,
          transformedOrder,
          `New order was assigned. ${transformedOrder.orderId}`
        )
        publishOrder(transformedOrder)
        await recordAuditLog({
          req,
          action: 'DISPATCH_ASSIGN_RIDER',
          targetType: 'Order',
          targetId: order._id,
          changes: { previousRider, riderId: args.riderId }
        })

        return transformedOrder
      } catch (error) {
        throw error
      }
    },
    notifyRiders: async(_, args, { req }) => {
      try {
        requireRole(req, ADMIN_ROLES)
        const order = await Order.findById(args.id)
        const transformedOrder = await transformOrder(order)
        publishToZoneRiders(order.zone.toString(), transformedOrder, 'new')
        sendNotificationToZoneRiders(order.zone.toString(), transformedOrder)
        publishOrder(transformedOrder)
        sendNotificationToUser(order.user.toString(), transformedOrder)
        return true
      } catch (err) {
        throw err
      }
    }
    // remove rider
  }
}
