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
      address: '100 Feet Road, Indiranagar, Bengaluru 560038',
      phone: '+91 80 4000 0100',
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
      firstName: 'Arjun',
      lastName: 'Mehta',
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
      firstName: 'Kavya',
      lastName: 'Rao',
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
      firstName: 'Rohan',
      lastName: 'Iyer',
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
      firstName: 'Ramesh', lastName: 'Gowda', email: 'ramesh.g@navorademo.com',
      phone: '+91 90000 00201', licenseNumber: 'KA01 20190001234',
      status: DriverStatus.ON_DELIVERY, rating: 4.9, totalDeliveries: 847, onTimeDeliveries: 823,
    },
    {
      firstName: 'Priya', lastName: 'Nair', email: 'priya.n@navorademo.com',
      phone: '+91 90000 00202', licenseNumber: 'KA01 20190002234',
      status: DriverStatus.AVAILABLE, rating: 4.7, totalDeliveries: 623, onTimeDeliveries: 589,
    },
    {
      firstName: 'Imran', lastName: 'Khan', email: 'imran.k@navorademo.com',
      phone: '+91 90000 00203', licenseNumber: 'KA01 20190003234',
      status: DriverStatus.ON_DELIVERY, rating: 4.6, totalDeliveries: 512, onTimeDeliveries: 476,
    },
    {
      firstName: 'Lakshmi', lastName: 'Shetty', email: 'lakshmi.s@navorademo.com',
      phone: '+91 90000 00204', licenseNumber: 'KA01 20190004234',
      status: DriverStatus.AVAILABLE, rating: 4.8, totalDeliveries: 391, onTimeDeliveries: 374,
    },
    {
      firstName: 'Suresh', lastName: 'Kumar', email: 'suresh.k@navorademo.com',
      phone: '+91 90000 00205', licenseNumber: 'KA01 20190005234',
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
      plateNumber: 'KA-01-AB-1001', make: 'Tata', model: 'Winger Cargo', year: 2022,
      type: VehicleType.VAN, status: VehicleStatus.ASSIGNED, capacityKg: 1000,
      color: 'White', fuelType: 'Diesel',
      currentLatitude: 12.9756, currentLongitude: 77.605, // MG Road
      driverIndex: 0,
    },
    {
      plateNumber: 'KA-05-CD-2002', make: 'Maruti Suzuki', model: 'Eeco', year: 2023,
      type: VehicleType.CAR, status: VehicleStatus.ACTIVE, capacityKg: 100,
      color: 'Silver', fuelType: 'CNG',
      currentLatitude: 12.9352, currentLongitude: 77.6245,
      driverIndex: 1,
    },
    {
      plateNumber: 'KA-03-EF-3003', make: 'Mahindra', model: 'Supro', year: 2021,
      type: VehicleType.VAN, status: VehicleStatus.ASSIGNED, capacityKg: 1500,
      color: 'Black', fuelType: 'Diesel',
      currentLatitude: 12.9784, currentLongitude: 77.6408,
      driverIndex: 2,
    },
    {
      plateNumber: 'KA-41-GH-4004', make: 'Bajaj', model: 'Pulsar 150', year: 2023,
      type: VehicleType.MOTORCYCLE, status: VehicleStatus.ACTIVE, capacityKg: 50,
      color: 'Red', fuelType: 'Petrol',
      currentLatitude: 12.925, currentLongitude: 77.5938,
      driverIndex: 3,
    },
    {
      plateNumber: 'KA-51-JK-5005', make: 'Ashok Leyland', model: 'Ecomet 1215', year: 2020,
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
      customerName: 'Kaveri Tech Solutions', customerPhone: '+91 90000 00301',
      pickupAddress: 'MG Road, Bengaluru', pickupLatitude: 12.9756, pickupLongitude: 77.605,
      deliveryAddress: 'ITPL Main Road, Whitefield, Bengaluru', deliveryLatitude: 12.9855, deliveryLongitude: 77.7363,
      weightKg: 25.5, scheduledAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    },
    {
      orderNumber: 'ORD-2024-002', status: OrderStatus.PENDING, priority: OrderPriority.NORMAL,
      customerName: 'Namma Fresh Mart', customerPhone: '+91 90000 00302',
      pickupAddress: 'KR Market, Bengaluru', pickupLatitude: 12.9634, pickupLongitude: 77.5773,
      deliveryAddress: '80 Feet Road, Koramangala, Bengaluru', deliveryLatitude: 12.9352, deliveryLongitude: 77.6245,
      weightKg: 12.0, scheduledAt: new Date(Date.now() + 1 * 60 * 60 * 1000),
    },
    {
      orderNumber: 'ORD-2024-003', status: OrderStatus.PENDING, priority: OrderPriority.URGENT,
      customerName: 'Arogya Medical Supplies', customerPhone: '+91 90000 00303',
      pickupAddress: 'Victoria Road, Bengaluru', pickupLatitude: 12.9667, pickupLongitude: 77.6082,
      deliveryAddress: '27th Main, HSR Layout, Bengaluru', deliveryLatitude: 12.9116, deliveryLongitude: 77.6474,
      weightKg: 5.0, scheduledAt: new Date(Date.now() + 30 * 60 * 1000), fragile: true,
    },
    {
      orderNumber: 'ORD-2024-004', status: OrderStatus.DELIVERED, priority: OrderPriority.NORMAL,
      customerName: 'Iyengar Home Bakery', customerPhone: '+91 90000 00304',
      pickupAddress: 'Sampige Road, Malleshwaram, Bengaluru', pickupLatitude: 13.0031, pickupLongitude: 77.5709,
      deliveryAddress: '4th Block, Jayanagar, Bengaluru', deliveryLatitude: 12.925, deliveryLongitude: 77.5938,
      weightKg: 8.0, scheduledAt: new Date(Date.now() - 4 * 60 * 60 * 1000),
      deliveredAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      actualDuration: 42, actualDistance: 3.2,
    },
    {
      orderNumber: 'ORD-2024-005', status: OrderStatus.ASSIGNED, priority: OrderPriority.HIGH,
      customerName: 'Mysore Silk Emporium', customerPhone: '+91 90000 00305',
      pickupAddress: 'Commercial Street, Bengaluru', pickupLatitude: 12.9822, pickupLongitude: 77.6083,
      deliveryAddress: '100 Feet Road, Indiranagar, Bengaluru', deliveryLatitude: 12.9719, deliveryLongitude: 77.6412,
      weightKg: 15.0, scheduledAt: new Date(Date.now() + 45 * 60 * 1000),
    },
    {
      orderNumber: 'ORD-2024-006', status: OrderStatus.DELIVERED, priority: OrderPriority.NORMAL,
      customerName: 'Green Leaf Nursery', customerPhone: '+91 90000 00306',
      pickupAddress: 'Lalbagh Road, Bengaluru', pickupLatitude: 12.9507, pickupLongitude: 77.5848,
      deliveryAddress: 'Phase 1, Electronic City, Bengaluru', deliveryLatitude: 12.8452, deliveryLongitude: 77.6602,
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

  // Past week of finished deliveries: [days ago, customer, area, lat, lng, minutes late]
  const history: [number, string, string, number, number, number][] = [
    [1, 'Deccan Books', 'BTM Layout', 12.9166, 77.6101, -20],
    [1, 'Cauvery Electronics', 'Marathahalli', 12.9591, 77.6974, -5],
    [2, 'Udupi Kitchen Supplies', 'Rajajinagar', 12.9915, 77.5554, -15],
    [3, 'Hampi Handicrafts', 'Hebbal', 13.0358, 77.597, 25],
    [3, 'Sagar Stationers', 'Banashankari', 12.9255, 77.5468, -30],
    [4, 'Nandi Organics', 'Yelahanka', 13.1007, 77.5963, -10],
    [5, 'Tunga Pharma', 'Bellandur', 12.926, 77.6762, -25],
    [6, 'Coorg Coffee House', 'Basavanagudi', 12.9421, 77.5754, -8],
  ];
  for (const [i, [daysAgo, customerName, area, lat, lng, late]] of history.entries()) {
    const scheduledAt = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
    const orderNumber = `ORD-2024-1${String(i).padStart(2, '0')}`;
    await prisma.order.upsert({
      where: { orderNumber },
      update: {},
      create: {
        organizationId: org.id, orderNumber, customerName, status: OrderStatus.DELIVERED,
        pickupAddress: 'MG Road, Bengaluru', pickupLatitude: 12.9756, pickupLongitude: 77.605,
        deliveryAddress: `${area}, Bengaluru`, deliveryLatitude: lat, deliveryLongitude: lng,
        scheduledAt, deliveredAt: new Date(scheduledAt.getTime() + late * 60 * 1000),
      },
    });
  }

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
          message: 'Order ORD-2024-001 is running 25 minutes late. Driver Ramesh is stuck in Outer Ring Road traffic.',
          relatedEntity: 'order:ORD-2024-001',
          isRead: false,
        },
        {
          organizationId: org.id,
          type: 'WARNING',
          title: 'Vehicle KA-51-JK-5005 Maintenance Due',
          message: 'Vehicle KA-51-JK-5005 (Ashok Leyland Ecomet) is currently in maintenance. Expected back: 2 days.',
          relatedEntity: 'vehicle:KA-51-JK-5005',
          isRead: false,
        },
        {
          organizationId: org.id,
          type: 'SUCCESS',
          title: 'ORD-2024-004 Delivered',
          message: 'Order ORD-2024-004 delivered successfully to Iyengar Home Bakery.',
          relatedEntity: 'order:ORD-2024-004',
          isRead: true,
        },
        {
          organizationId: org.id,
          type: 'INFO',
          title: 'New Urgent Order',
          message: 'ORD-2024-003 (Arogya Medical Supplies) requires immediate dispatch — marked URGENT.',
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
