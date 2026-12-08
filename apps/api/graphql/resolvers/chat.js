const Order = require('../../models/order')
const Message = require('../../models/message')
const User = require('../../models/user')
const { transformMessage, transformOrder } = require('./merge')
const {
  sendNotificationToRider,
  sendNotificationToUser
} = require('../../helpers/notifications')
const {
  sendNotificationToCustomerWeb
} = require('../../helpers/firebase-web-notifications')
const { withFilter } = require('graphql-subscriptions')
const {
  pubsub,
  SUBSCRIPTION_MESSAGE,
  publishNewMessage
} = require('../../helpers/pubsub')
const { requireOrderAccess, requireRole } = require('../../helpers/guards')
const MessagingResolver = {
  Subscription: {
    subscriptionNewMessage: {
      subscribe: withFilter(
        () => pubsub.asyncIterator(SUBSCRIPTION_MESSAGE),
        (payload, args, context) => {
          const orderId = payload.subscriptionNewMessage.order
          return orderId === args.order
        }
      )
    }
  },
  Query: {
    chat: async(_, { order: orderID }, { req }) => {
      console.log('chat', orderID)
      try {
        const order = await Order.findById(orderID)
        if (!order) throw new Error('Order does not exist')
        requireOrderAccess(req, order)
        return order.chat.reverse().map(transformMessage)
      } catch (error) {
        console.log('error chat', orderID, error)
        throw error
      }
    }
  },
  Mutation: {
    markOrderChatReadByRider: async(_, { orderId }, { req }) => {
      requireRole(req, ['RIDER'])
      await Order.updateOne(
        { _id: orderId, rider: req.userId },
        { chatLastReadByRider: new Date() }
      )
      return true
    },
    sendChatMessage: async(_, { message, orderId }, { req }) => {
      console.log('sendChatMessage', message, orderId)
      try {
        const order = await Order.findById(orderId)
        if (!order) throw new Error('Order does not exist')
        requireOrderAccess(req, order)
        const messageObj = new Message({
          ...message
        })
        const transformedOrder = transformOrder(order)
        await Order.updateOne(
          { _id: order._id },
          { $push: { chat: messageObj } }
        )
        if (order.user && String(order.user) === String(req.userId) && order.rider) {
          // send notification to rider
          sendNotificationToRider(
            order.rider,
            transformedOrder,
            message.message,
            'chat'
          )
        }
        if (order.rider && String(order.rider) === String(req.userId) && order.user) {
          // send notification to user
          sendNotificationToUser(
            order.user,
            transformedOrder,
            message.message,
            'chat'
          )
          const findUser = await User.findById(order.user)
          if (findUser?.notificationTokenWeb) {
            sendNotificationToCustomerWeb(
              findUser.notificationTokenWeb,
              'New message: ',
              message.message
            )
          }
        }
        // call subscription publish chat
        const transformedMessage = transformMessage(messageObj)
        publishNewMessage({ ...transformedMessage, order: order.id })
        return { success: true, data: transformedMessage }
      } catch (error) {
        console.log(error)
        return {
          success: false,
          message: error.message
        }
      }
    }
    // recieves message object along with order id, add new message object in array, send notification to customer/rider, publish order subscription
  }
}

module.exports = MessagingResolver
