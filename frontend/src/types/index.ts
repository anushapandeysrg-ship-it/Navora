// =============================================================================
// types/index.ts — Shared frontend types
// =============================================================================

export type OrderStatus = 'PENDING' | 'ASSIGNED' | 'PICKED_UP' | 'IN_TRANSIT' | 'DELAYED' | 'DELIVERED' | 'FAILED' | 'CANCELLED';
export type OrderPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export type DriverStatus = 'AVAILABLE' | 'ON_DELIVERY' | 'ON_DUTY' | 'UNAVAILABLE' | 'OFF_DUTY' | 'SUSPENDED';
export type VehicleStatus = 'ACTIVE' | 'IN_MAINTENANCE' | 'RETIRED' | 'ASSIGNED';
export type VehicleType = 'MOTORCYCLE' | 'CAR' | 'VAN' | 'TRUCK' | 'CARGO_TRUCK';
export type UserRole = 'ADMIN' | 'OPERATIONS_MANAGER' | 'DISPATCHER' | 'VIEWER';

export interface Driver {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  status: DriverStatus;
  rating: number;
  totalDeliveries: number;
  onTimeDeliveries: number;
  avatarUrl?: string;
}

export interface Vehicle {
  id: string;
  plateNumber: string;
  make: string;
  model: string;
  year: number;
  type: VehicleType;
  status: VehicleStatus;
  capacityKg: number;
  currentLatitude?: number;
  currentLongitude?: number;
  driver?: Driver;
}

export interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  priority: OrderPriority;
  customerName: string;
  customerPhone?: string;
  pickupAddress: string;
  pickupLatitude: number;
  pickupLongitude: number;
  deliveryAddress: string;
  deliveryLatitude: number;
  deliveryLongitude: number;
  weightKg?: number;
  scheduledAt?: string;
  deliveredAt?: string;
  estimatedDuration?: number;
  fragile: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  meta?: Record<string, unknown>;
}

export interface ApiError {
  success: false;
  error: string;
  details?: unknown;
  code?: string;
}

export type NotificationType = 'INFO' | 'WARNING' | 'ALERT' | 'SUCCESS' | 'ERROR';

export interface Notification {
  id: string;
  type: NotificationType;
  category: string;
  relatedEntity: string | null;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationList {
  items: Notification[];
  unreadCount: number;
}
