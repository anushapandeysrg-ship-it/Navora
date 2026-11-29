// =============================================================================
// prisma/seed.ts — Database seed with realistic demo data for NAVORA
//
// Run with: npm run db:seed
// This creates demo data for development and testing.
// =============================================================================

import { PrismaClient, DriverStatus, VehicleStatus, VehicleType, OrderStatus, OrderPriority } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed...');

  // ---------------------------------------------------------------------------
  // Organization
  // ---------------------------------------------------------------------------
  const org = await prisma.organization.upsert({
    where: { slug: 'navora-demo' },
    update: {},
    create: {
      name: 'Navora Demo Logistics',
      slug: 'navora-demo',
      address: '123 Fleet Street, San Francisco, CA 94105',
      phone: '+1-415-555-0100',
      email: 'ops@navorademo.com',
    },
  });
  console.log(`✅ Organization: ${org.name}`);

  // ---------------------------------------------------------------------------
  // Users
  // ---------------------------------------------------------------------------
  const passwordHash = await argon2.hash('Password123', {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });

  const admin = await prisma.user.upsert({
    where: { email: 'admin@navorademo.com' },
    update: {},
    create: {
      organizationId: org.id,
      email: 'admin@navorademo.com',
      passwordHash,
      firstName: 'Alex',
      lastName: 'Morgan',
      role: 'ADMIN',
      status: 'ACTIVE',
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: 'manager@navorademo.com' },
    update: {},
    create: {
      organizationId: org.id,
      email: 'manager@navorademo.com',
      passwordHash,
      firstName: 'Jordan',
      lastName: 'Lee',
      role: 'OPERATIONS_MANAGER',
      status: 'ACTIVE',
    },
  });

  const dispatcher = await prisma.user.upsert({
    where: { email: 'dispatcher@navorademo.com' },
    update: {},
    create: {
      organizationId: org.id,
      email: 'dispatcher@navorademo.com',
      passwordHash,
      firstName: 'Sam',
      lastName: 'Rivera',
      role: 'DISPATCHER',
      status: 'ACTIVE',
    },
  });

  console.log(`✅ Users: admin, manager, dispatcher (password: Password123)`);

  // ---------------------------------------------------------------------------
  // Drivers
  // ---------------------------------------------------------------------------
  const driversData = [
    {
      firstName: 'Carlos', lastName: 'Mendez', email: 'carlos.m@navorademo.com',
      phone: '+1-415-555-0201', licenseNumber: 'CA-DL-001234',
      status: DriverStatus.ON_DELIVERY, rating: 4.9, totalDeliveries: 847, onTimeDeliveries: 823,
    },
    {
      firstName: 'Priya', lastName: 'Sharma', email: 'priya.s@navorademo.com',
      phone: '+1-415-555-0202', licenseNumber: 'CA-DL-002345',
      status: DriverStatus.AVAILABLE, rating: 4.7, totalDeliveries: 623, onTimeDeliveries: 589,
    },
    {
      firstName: 'Marcus', lastName: 'Johnson', email: 'marcus.j@navorademo.com',
      phone: '+1-415-555-0203', licenseNumber: 'CA-DL-003456',
      status: DriverStatus.ON_DELIVERY, rating: 4.6, totalDeliveries: 512, onTimeDeliveries: 476,
    },
    {
      firstName: 'Aisha', lastName: 'Okonkwo', email: 'aisha.o@navorademo.com',
      phone: '+1-415-555-0204', licenseNumber: 'CA-DL-004567',
      status: DriverStatus.AVAILABLE, rating: 4.8, totalDeliveries: 391, onTimeDeliveries: 374,
    },
    {
      firstName: 'David', lastName: 'Chen', email: 'david.c@navorademo.com',
      phone: '+1-415-555-0205', licenseNumber: 'CA-DL-005678',
      status: DriverStatus.OFF_DUTY, rating: 4.5, totalDeliveries: 289, onTimeDeliveries: 265,
    },
  ];

  const drivers = [];
  for (const driverData of driversData) {
    const driver = await prisma.driver.upsert({
      where: { email: driverData.email },
      update: {},
      create: { organizationId: org.id, ...driverData },
    });
    drivers.push(driver);
  }
  console.log(`✅ Drivers: ${drivers.length} seeded`);

  // ---------------------------------------------------------------------------
  // Vehicles
  // ---------------------------------------------------------------------------
  const vehiclesData = [
    {
      plateNumber: 'NAV-001', make: 'Ford', model: 'Transit', year: 2022,
      type: VehicleType.VAN, status: VehicleStatus.ASSIGNED, capacityKg: 1000,
      color: 'White', fuelType: 'Diesel',
      currentLatitude: 37.7749, currentLongitude: -122.4194, // San Francisco
      driverIndex: 0,
    },
    {
      plateNumber: 'NAV-002', make: 'Toyota', model: 'Prius', year: 2023,
      type: VehicleType.CAR, status: VehicleStatus.ACTIVE, capacityKg: 100,
      color: 'Silver', fuelType: 'Hybrid',
      currentLatitude: 37.7847, currentLongitude: -122.4089,
      driverIndex: 1,
    },
    {
      plateNumber: 'NAV-003', make: 'Mercedes', model: 'Sprinter', year: 2021,
      type: VehicleType.VAN, status: VehicleStatus.ASSIGNED, capacityKg: 1500,
      color: 'Black', fuelType: 'Diesel',
      currentLatitude: 37.7681, currentLongitude: -122.4475,
      driverIndex: 2,
    },
    {
      plateNumber: 'NAV-004', make: 'Honda', model: 'CB500', year: 2023,
      type: VehicleType.MOTORCYCLE, status: VehicleStatus.ACTIVE, capacityKg: 50,
      color: 'Red', fuelType: 'Petrol',
      currentLatitude: 37.7955, currentLongitude: -122.3937,
      driverIndex: 3,
    },
    {
      plateNumber: 'NAV-005', make: 'Isuzu', model: 'NQR', year: 2020,
      type: VehicleType.TRUCK, status: VehicleStatus.IN_MAINTENANCE, capacityKg: 5000,
      color: 'Blue', fuelType: 'Diesel',
      currentLatitude: null, currentLongitude: null,
      driverIndex: null,
    },
  ];

  const vehicles = [];
  for (const { driverIndex, ...vehicleData } of vehiclesData) {
    const driverId = driverIndex !== null ? drivers[driverIndex].id : null;
    const vehicle = await prisma.vehicle.upsert({
      where: { plateNumber: vehicleData.plateNumber },
      update: {},
      create: {
        organizationId: org.id,
        driverId,
        ...vehicleData,
        lastLocationAt: vehicleData.currentLatitude ? new Date() : null,
      },
    });
    vehicles.push(vehicle);
  }
  console.log(`✅ Vehicles: ${vehicles.length} seeded`);

  // ---------------------------------------------------------------------------
  // Orders
  // ---------------------------------------------------------------------------
  const ordersData = [
    {
      orderNumber: 'ORD-2024-001', status: OrderStatus.IN_TRANSIT, priority: OrderPriority.HIGH,
      customerName: 'TechCorp Inc.', customerPhone: '+1-415-555-0301',
      pickupAddress: '100 Mission St, San Francisco, CA', pickupLatitude: 37.7879, pickupLongitude: -122.3977,
      deliveryAddress: '500 Howard St, San Francisco, CA', deliveryLatitude: 37.7869, deliveryLongitude: -122.3932,
      weightKg: 25.5, scheduledAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    },
    {
      orderNumber: 'ORD-2024-002', status: OrderStatus.PENDING, priority: OrderPriority.NORMAL,
      customerName: 'Fresh Foods Co.', customerPhone: '+1-415-555-0302',
      pickupAddress: '200 Market St, San Francisco, CA', pickupLatitude: 37.7937, pickupLongitude: -122.3965,
      deliveryAddress: '800 Brannan St, San Francisco, CA', deliveryLatitude: 37.7726, deliveryLongitude: -122.4042,
      weightKg: 12.0, scheduledAt: new Date(Date.now() + 1 * 60 * 60 * 1000),
    },
    {
      orderNumber: 'ORD-2024-003', status: OrderStatus.PENDING, priority: OrderPriority.URGENT,
      customerName: 'MedSupply Plus', customerPhone: '+1-415-555-0303',
      pickupAddress: '50 Fremont St, San Francisco, CA', pickupLatitude: 37.7899, pickupLongitude: -122.3985,
      deliveryAddress: '1200 Valencia St, San Francisco, CA', deliveryLatitude: 37.7568, deliveryLongitude: -122.4206,
      weightKg: 5.0, scheduledAt: new Date(Date.now() + 30 * 60 * 1000), fragile: true,
    },
    {
      orderNumber: 'ORD-2024-004', status: OrderStatus.DELIVERED, priority: OrderPriority.NORMAL,
      customerName: 'Sunrise Bakery', customerPhone: '+1-415-555-0304',
      pickupAddress: '300 Broadway, San Francisco, CA', pickupLatitude: 37.7984, pickupLongitude: -122.4019,
      deliveryAddress: '400 Pacific Ave, San Francisco, CA', deliveryLatitude: 37.7996, deliveryLongitude: -122.4039,
      weightKg: 8.0, scheduledAt: new Date(Date.now() - 4 * 60 * 60 * 1000),
      deliveredAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      actualDuration: 42, actualDistance: 3.2,
    },
    {
      orderNumber: 'ORD-2024-005', status: OrderStatus.ASSIGNED, priority: OrderPriority.HIGH,
      customerName: 'Luxe Retail Ltd.', customerPhone: '+1-415-555-0305',
      pickupAddress: '150 Spear St, San Francisco, CA', pickupLatitude: 37.7913, pickupLongitude: -122.3932,
      deliveryAddress: '200 King St, San Francisco, CA', deliveryLatitude: 37.7756, deliveryLongitude: -122.3936,
      weightKg: 15.0, scheduledAt: new Date(Date.now() + 45 * 60 * 1000),
    },
    {
      orderNumber: 'ORD-2024-006', status: OrderStatus.DELIVERED, priority: OrderPriority.NORMAL,
      customerName: 'Green Garden LLC', customerPhone: '+1-415-555-0306',
      pickupAddress: '75 Folsom St, San Francisco, CA', pickupLatitude: 37.7889, pickupLongitude: -122.3949,
      deliveryAddress: '900 Harrison St, San Francisco, CA', deliveryLatitude: 37.7791, deliveryLongitude: -122.4044,
      weightKg: 30.0, scheduledAt: new Date(Date.now() - 6 * 60 * 60 * 1000),
      deliveredAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
      actualDuration: 55, actualDistance: 4.8,
    },
  ];

  for (const orderData of ordersData) {
    await prisma.order.upsert({
      where: { orderNumber: orderData.orderNumber },
      update: {},
      create: { organizationId: org.id, ...orderData },
    });
  }
  console.log(`✅ Orders: ${ordersData.length} seeded`);

  // ---------------------------------------------------------------------------
  // Notifications
  // ---------------------------------------------------------------------------
  const existingNotifications = await prisma.notification.count({ where: { organizationId: org.id } });
  if (existingNotifications === 0) {
    await prisma.notification.createMany({
      data: [
        {
          organizationId: org.id,
          type: 'ALERT',
          title: 'ORD-2024-001 Delayed',
          message: 'Order ORD-2024-001 is running 25 minutes late. Driver Carlos is in heavy traffic.',
          relatedEntity: 'order:ORD-2024-001',
          isRead: false,
        },
        {
          organizationId: org.id,
          type: 'WARNING',
          title: 'Vehicle NAV-005 Maintenance Due',
          message: 'Vehicle NAV-005 (Isuzu NQR) is currently in maintenance. Expected back: 2 days.',
          relatedEntity: 'vehicle:NAV-005',
          isRead: false,
        },
        {
          organizationId: org.id,
          type: 'SUCCESS',
          title: 'ORD-2024-004 Delivered',
          message: 'Order ORD-2024-004 delivered successfully to Sunrise Bakery.',
          relatedEntity: 'order:ORD-2024-004',
          isRead: true,
        },
        {
          organizationId: org.id,
          type: 'INFO',
          title: 'New Urgent Order',
          message: 'ORD-2024-003 (MedSupply Plus) requires immediate dispatch — marked URGENT.',
          relatedEntity: 'order:ORD-2024-003',
          isRead: false,
        },
      ],
    });
    console.log('✅ Notifications seeded');
  }

  console.log('\n🎉 Seed complete!');
  console.log('='.repeat(50));
  console.log('Demo login credentials:');
  console.log('  Admin:      admin@navorademo.com / Password123');
  console.log('  Manager:    manager@navorademo.com / Password123');
  console.log('  Dispatcher: dispatcher@navorademo.com / Password123');
  console.log('='.repeat(50));
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
