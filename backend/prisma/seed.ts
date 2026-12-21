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
      status: DriverStatus.AVAILABLE, rating: 4.9, totalDeliveries: 847, onTimeDeliveries: 823,
    },
    {
      firstName: 'Priya', lastName: 'Nair', email: 'priya.n@navorademo.com',
      phone: '+91 90000 00202', licenseNumber: 'KA01 20190002234',
      status: DriverStatus.AVAILABLE, rating: 4.7, totalDeliveries: 623, onTimeDeliveries: 589,
    },
    {
      firstName: 'Imran', lastName: 'Khan', email: 'imran.k@navorademo.com',
      phone: '+91 90000 00203', licenseNumber: 'KA01 20190003234',
      status: DriverStatus.AVAILABLE, rating: 4.6, totalDeliveries: 512, onTimeDeliveries: 476,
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
      orderNumber: 'ORD-2024-001', status: OrderStatus.PENDING, priority: OrderPriority.HIGH,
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
      orderNumber: 'ORD-2024-005', status: OrderStatus.PENDING, priority: OrderPriority.HIGH,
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
  // Extra fleet and workload so dispatch, simulation and batching have room to work
  // ---------------------------------------------------------------------------
  const moreDrivers = [
    ['Anitha', 'Reddy', 'anitha.r', 4.8, 702, 668, DriverStatus.AVAILABLE],
    ['Vikram', 'Hegde', 'vikram.h', 4.4, 355, 318, DriverStatus.AVAILABLE],
    ['Meena', 'Krishnan', 'meena.k', 4.9, 918, 897, DriverStatus.AVAILABLE],
    ['Manjunath', 'Patil', 'manjunath.p', 4.3, 204, 177, DriverStatus.AVAILABLE],
    ['Divya', 'Bhat', 'divya.b', 4.7, 466, 438, DriverStatus.ON_DUTY],
    ['Farhan', 'Sheikh', 'farhan.s', 4.5, 310, 285, DriverStatus.AVAILABLE],
  ] as const;
  const extraDrivers = [];
  for (const [i, [firstName, lastName, handle, rating, totalDeliveries, onTimeDeliveries, status]] of moreDrivers.entries()) {
    extraDrivers.push(await prisma.driver.upsert({
      where: { email: `${handle}@navorademo.com` },
      update: {},
      create: {
        organizationId: org.id, firstName, lastName, email: `${handle}@navorademo.com`,
        phone: `+91 90000 00${210 + i}`, licenseNumber: `KA05 2020000${6 + i}234`,
        status, rating, totalDeliveries, onTimeDeliveries,
      },
    }));
  }

  const moreVehicles = [
    ['KA-02-MN-6006', 'Tata', 'Ace Gold', VehicleType.VAN, 750, 12.9279, 77.6271, 0, 'Diesel'],
    ['KA-04-PQ-7007', 'Mahindra', 'Jeeto', VehicleType.VAN, 650, 13.0098, 77.5511, 1, 'CNG'],
    ['KA-53-RS-8008', 'Honda', 'Activa 6G', VehicleType.MOTORCYCLE, 30, 12.9698, 77.75, 2, 'Petrol'],
    ['KA-01-TU-9009', 'Eicher', 'Pro 2049', VehicleType.TRUCK, 3000, 13.0358, 77.597, 3, 'Diesel'],
    ['KA-05-VW-1010', 'Maruti Suzuki', 'Super Carry', VehicleType.VAN, 740, 12.9166, 77.6101, 4, 'CNG'],
    ['KA-03-XY-1111', 'Hero', 'Splendor Plus', VehicleType.MOTORCYCLE, 40, 12.8452, 77.6602, 5, 'Petrol'],
  ] as const;
  const extraVehicles = [];
  for (const [plateNumber, make, model, type, capacityKg, lat, lng, who, fuelType] of moreVehicles) {
    extraVehicles.push(await prisma.vehicle.upsert({
      where: { plateNumber },
      update: {},
      create: {
        organizationId: org.id, driverId: extraDrivers[who]!.id, plateNumber, make, model, year: 2022, type,
        status: VehicleStatus.ACTIVE, capacityKg, fuelType, color: 'White',
        currentLatitude: lat, currentLongitude: lng, lastLocationAt: new Date(),
        maintenanceDueAt: new Date(Date.now() + (10 + who * 15) * 24 * 60 * 60 * 1000),
      },
    }));
  }

  // Service history for a few vehicles
  const services: [number, string, number, number][] = [
    [0, 'Oil and filter change', 3200, 45], [0, 'Brake pad replacement', 5400, 120],
    [1, 'Tyre rotation', 1200, 30], [2, 'Clutch overhaul', 9800, 80],
    [4, 'Engine repair (in workshop)', 42000, 3], [6, 'General service', 2800, 60], [9, 'Battery replacement', 6500, 25],
  ];
  const allVehicles = [...vehicles, ...extraVehicles];
  for (const [index, description, cost, daysAgo] of services) {
    const vehicleId = allVehicles[index]!.id;
    const performedAt = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
    const exists = await prisma.maintenanceRecord.findFirst({ where: { vehicleId, description } });
    if (!exists) await prisma.maintenanceRecord.create({ data: { vehicleId, description, cost, performedAt } });
  }

  // More waiting orders across Bengaluru: [customer, priority, kg, due in minutes, pickup, p-lat, p-lng, drop, d-lat, d-lng, fragile]
  const waiting: [string, OrderPriority, number, number, string, number, number, string, number, number, boolean][] = [
    ['Sri Krishna Sweets', OrderPriority.NORMAL, 18, 120, 'Jayanagar 4th Block', 12.925, 77.5938, 'JP Nagar 6th Phase', 12.8996, 77.5851, false],
    ['Bangalore Books Hub', OrderPriority.NORMAL, 22, 150, 'Gandhi Bazaar', 12.9441, 77.5714, 'Basavanagudi', 12.9421, 77.5754, false],
    ['Lotus Pharmacy', OrderPriority.URGENT, 4, 40, 'Shivajinagar', 12.9857, 77.6057, 'Cox Town', 13.0, 77.6176, true],
    ['TechBay Electronics', OrderPriority.HIGH, 60, 90, 'SP Road', 12.9716, 77.5765, 'Bellandur', 12.926, 77.6762, true],
    ['Malnad Spices', OrderPriority.NORMAL, 35, 180, 'Yeshwanthpur', 13.0285, 77.5409, 'Rajajinagar', 12.9915, 77.5554, false],
    ['Vidyarthi Stationery', OrderPriority.LOW, 10, 300, 'Chickpet', 12.9667, 77.5757, 'Banashankari', 12.9255, 77.5468, false],
    ['Hosahalli Dairy', OrderPriority.HIGH, 120, 75, 'Peenya', 13.0285, 77.5197, 'Hebbal', 13.0358, 77.597, false],
    ['Cubbon Cafe Supplies', OrderPriority.NORMAL, 45, 135, 'Cubbon Park', 12.9763, 77.5929, 'Domlur', 12.9609, 77.6387, false],
    ['Whitefield Furnishings', OrderPriority.HIGH, 220, 110, 'Whitefield', 12.9698, 77.75, 'Marathahalli', 12.9591, 77.6974, false],
    ['Sunrise Florists', OrderPriority.URGENT, 8, 35, 'KR Puram', 13.0, 77.6958, 'Indiranagar', 12.9719, 77.6412, true],
    ['Electronic City Parts', OrderPriority.NORMAL, 80, 200, 'Electronic City', 12.8452, 77.6602, 'BTM Layout', 12.9166, 77.6101, false],
    ['Nagarbhavi Grocers', OrderPriority.NORMAL, 55, 160, 'Nagarbhavi', 12.9606, 77.5116, 'Vijayanagar', 12.9719, 77.5303, false],
  ];
  for (const [i, [customerName, priority, weightKg, dueMin, pickupAddress, pickupLatitude, pickupLongitude, area, deliveryLatitude, deliveryLongitude, fragile]] of waiting.entries()) {
    const orderNumber = `ORD-2024-2${String(i).padStart(2, '0')}`;
    await prisma.order.upsert({
      where: { orderNumber },
      update: {},
      create: {
        organizationId: org.id, orderNumber, customerName, priority, weightKg, fragile,
        status: OrderStatus.PENDING, scheduledAt: new Date(Date.now() + dueMin * 60 * 1000),
        pickupAddress: `${pickupAddress}, Bengaluru`, pickupLatitude, pickupLongitude,
        deliveryAddress: `${area}, Bengaluru`, deliveryLatitude, deliveryLongitude,
      },
    });
  }

  // Two clusters of orders that share an area, so delivery batching has something to group:
  // a Koramangala warehouse sending to the east, and an ITPL hub sending around Whitefield
  const clusters: [string, string, number, number, string, number, number, number, number][] = [
    ['Koramangala Hub', 'Koramangala 5th Block', 12.9352, 77.6245, 'Indiranagar 12th Main', 12.9784, 77.6408, 18, 200],
    ['Koramangala Hub', 'Koramangala 5th Block', 12.9358, 77.6251, 'Domlur', 12.9609, 77.6387, 25, 230],
    ['Koramangala Hub', 'Koramangala 5th Block', 12.9349, 77.6239, 'HAL 2nd Stage', 12.9716, 77.6411, 12, 260],
    ['Koramangala Hub', 'Koramangala 5th Block', 12.9355, 77.6247, 'Ejipura', 12.9387, 77.6298, 30, 190],
    ['ITPL Hub', 'ITPL Main Road, Whitefield', 12.9855, 77.7363, 'Kundalahalli', 12.9698, 77.7165, 22, 210],
    ['ITPL Hub', 'ITPL Main Road, Whitefield', 12.9861, 77.7371, 'Brookefield', 12.9654, 77.7176, 15, 240],
    ['ITPL Hub', 'ITPL Main Road, Whitefield', 12.9849, 77.7358, 'Marathahalli Bridge', 12.9591, 77.6974, 28, 270],
  ];
  for (const [i, [customerName, pickupAddress, pickupLatitude, pickupLongitude, area, deliveryLatitude, deliveryLongitude, weightKg, dueMin]] of clusters.entries()) {
    const orderNumber = `ORD-2024-4${String(i).padStart(2, '0')}`;
    await prisma.order.upsert({
      where: { orderNumber },
      update: {},
      create: {
        organizationId: org.id, orderNumber, customerName: `${area} Customer`, priority: OrderPriority.NORMAL, weightKg,
        status: OrderStatus.PENDING, scheduledAt: new Date(Date.now() + dueMin * 60 * 1000),
        pickupAddress: `${customerName}, ${pickupAddress}, Bengaluru`, pickupLatitude, pickupLongitude,
        deliveryAddress: `${area}, Bengaluru`, deliveryLatitude, deliveryLongitude,
      },
    });
  }

  // More finished deliveries over the past two weeks, for charts and on-time history
  const areas: [string, number, number][] = [
    ['Koramangala', 12.9352, 77.6245], ['Indiranagar', 12.9719, 77.6412], ['HSR Layout', 12.9116, 77.6474],
    ['Jayanagar', 12.925, 77.5938], ['Malleshwaram', 13.0031, 77.5709], ['Whitefield', 12.9698, 77.75],
    ['Sarjapur Road', 12.9107, 77.6869], ['Hebbal', 13.0358, 77.597],
  ];
  const lates = [-18, -6, 12, -25, 4, -10, 32, -15, -3, 18, -22, -8];
  for (let i = 0; i < 24; i++) {
    const [area, lat, lng] = areas[i % areas.length]!;
    const scheduledAt = new Date(Date.now() - (1 + Math.floor(i / 2)) * 24 * 60 * 60 * 1000 - (i % 5) * 3_600_000);
    const orderNumber = `ORD-2024-3${String(i).padStart(2, '0')}`;
    await prisma.order.upsert({
      where: { orderNumber },
      update: {},
      create: {
        organizationId: org.id, orderNumber, customerName: `${area} Retail ${i + 1}`, status: OrderStatus.DELIVERED,
        priority: i % 6 === 0 ? OrderPriority.HIGH : OrderPriority.NORMAL, weightKg: 5 + (i * 7) % 60,
        pickupAddress: 'MG Road, Bengaluru', pickupLatitude: 12.9756, pickupLongitude: 77.605,
        deliveryAddress: `${area}, Bengaluru`, deliveryLatitude: lat, deliveryLongitude: lng,
        scheduledAt, deliveredAt: new Date(scheduledAt.getTime() + lates[i % lates.length]! * 60 * 1000),
      },
    });
  }
  console.log('✅ Extra demo data: 6 drivers, 6 vehicles, 19 waiting orders (7 in two batchable clusters), 24 past deliveries, service history');

  // Notifications are not seeded: the app creates them from real events.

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
