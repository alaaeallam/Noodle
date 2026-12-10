import { ReactNode } from "react";
import { ORDER_TYPE } from "../types";
import { IGlobalComponentProps } from "./global.interface";
import { IRestaurantProfile } from "./resturant.interface";
import { IRiderProfile } from "./user.interface";

export interface IOrderComponentProps extends IGlobalComponentProps {

  tab: ORDER_TYPE;
  isReadyToPickUp?: boolean;
}

export interface IOrder {
  _id: string;
  orderId: string;
  paymentMethod?: string;
  instructions?: string | null;
  items: Array<{
    variation: {
      price: number;
      title: string;
    };
    addons?: Array<{
      _id: string;
      options: Array<{
        _id: string;
        price: number;
        title: string;
      }>;
    }>;
    description: ReactNode;
    image: string;
    title: string;
    quantity: number;
  }>;
  user: {
    _id: string;
    name: string;
    phone: string;
  };
  paymentStatus: string;
  createdAt: string;
  acceptedAt: string;
  deliveryAddress: {
    deliveryAddress: string;
    location: {
      coordinates: Array<number>;
    };
  };
  orderAmount: number;
  orderStatus: string;
  preparationTime: string;
  completionTime: string;
  isPickedUp: boolean;
  isReadyToPickUp?: boolean;
  isRiderRinged: boolean;
  hasUnreadChatForRider?: boolean;
  rider: IRiderProfile;
  restaurant: IRestaurantProfile;
  proofOfDelivery?: {
    otpRequired?: boolean;
    verifiedAt?: string | null;
  } | null;
}
