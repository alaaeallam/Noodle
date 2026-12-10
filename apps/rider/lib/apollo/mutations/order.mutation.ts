import { gql } from "@apollo/client";

// Selection matches RIDER_ORDERS exactly - both write into the same
// normalized Order cache entries, and Apollo's cache logs "Missing field"
// warnings when one operation's selection is a subset of another's for the
// same object.
const ORDER_FIELDS = `
  _id
  orderId
  createdAt
  acceptedAt
  pickedAt
  assignedAt
  isPickedUp
  isReadyToPickUp
  deliveredAt
  expectedTime
  deliveryCharges
  restaurant {
    _id
    name
    image
    address
    location {
      coordinates
    }
  }
  deliveryAddress {
    location {
      coordinates
    }
    deliveryAddress
    label
    details
  }
  items {
    _id
    title
    food
    description
    image
    quantity
    variation {
      _id
      title
      price
    }
    addons {
      _id
      options {
        _id
        title
        price
      }
      title
      description
      quantityMinimum
      quantityMaximum
    }
    isActive
    createdAt
  }
  user {
    _id
    name
    phone
  }
  paymentMethod
  paidAmount
  orderAmount
  paymentStatus
  orderStatus
  tipping
  taxationAmount
  reason
  isRiderRinged
  preparationTime
  hasUnreadChatForRider
  rider {
    _id
    name
    username
  }
  proofOfDelivery {
    otpRequired
    verifiedAt
  }
`;

export const ASSIGN_ORDER = gql`
  mutation AssignOrder($id: String!) {
    assignOrder(id: $id) {
      ${ORDER_FIELDS}
    }
  }
`;

export const UPDATE_ORDER_STATUS_RIDER = gql`
  mutation UpdateOrderStatusRider(
    $id: String!
    $status: String!
    $deliveryOtp: String
    $deliveryPhotoUrl: String
  ) {
    updateOrderStatusRider(
      id: $id
      status: $status
      deliveryOtp: $deliveryOtp
      deliveryPhotoUrl: $deliveryPhotoUrl
    ) {
      ${ORDER_FIELDS}
    }
  }
`;

export const cancelOrder = `#graphql
          mutation($abortOrderId: String!){
            abortOrder(id: $abortOrderId) {
              _id
              orderStatus
            }
          }`;

export const reviewOrder = gql`
  mutation ReviewOrder($order: String!, $rating: Int!, $description: String) {
    reviewOrder(
      reviewInput: { order: $order, rating: $rating, description: $description }
    ) {
      _id
      orderId
      restaurant {
        _id
        name
        image
        address
        location {
          coordinates
        }
      }
      deliveryAddress {
        location {
          coordinates
        }
        deliveryAddress
        id
      }
      items {
        _id
        title
        food
        description
        quantity
        variation {
          _id
          title
          price
          discounted
        }
        addons {
          _id
          options {
            _id
            title
            description
            price
          }
          title
          description
          quantityMinimum
          quantityMaximum
        }
      }
      user {
        _id
        name
        phone
      }
      rider {
        _id
        name
      }
      review {
        _id
      }
      paymentMethod
      paidAmount
      orderAmount
      orderStatus
      tipping
      taxationAmount
      createdAt
      completionTime
      preparationTime
      orderDate
      expectedTime
      isPickedUp
      deliveryCharges
      acceptedAt
      pickedAt
      deliveredAt
      cancelledAt
      assignedAt
    }
  }
`;

export const placeOrder = `#graphql 
  mutation PlaceOrder($restaurant:String!,$orderInput:[OrderInput!]!,$paymentMethod:String!,$couponCode:String,$tipping:Float!, $taxationAmount: Float!,$address:AddressInput!, $orderDate: String!,$isPickedUp: Boolean!, $deliveryCharges: Float!, $instructions: String){
    placeOrder(restaurant:$restaurant,orderInput: $orderInput,paymentMethod:$paymentMethod,couponCode:$couponCode,tipping:$tipping, taxationAmount: $taxationAmount, address:$address, orderDate: $orderDate,isPickedUp: $isPickedUp, deliveryCharges:$deliveryCharges, instructions: $instructions) {
      _id
      orderId
      restaurant{
        _id
        name
        image
        address
        location{coordinates}
      }
      deliveryAddress{
        location{coordinates}
        deliveryAddress
        id
      }
      items{
        _id
        title
        food
        description
        quantity
        variation{
          _id
          title
          price
          discounted
        }
        addons{
          _id
          options{
            _id
            title
            description
            price
          }
          title
          description
          quantityMinimum
          quantityMaximum
        }
      }
      user{
        _id
        name
        phone
      }
      rider{
        _id
        name
      }
      review{
        _id
      }
      paymentMethod
      paidAmount
      orderAmount
      orderStatus
      orderDate
      expectedTime
      isPickedUp
      tipping
      taxationAmount
      createdAt
      completionTime
      preparationTime
      deliveryCharges
      acceptedAt
      pickedAt
      deliveredAt
      cancelledAt
      assignedAt
      instructions
    }
  }`;
