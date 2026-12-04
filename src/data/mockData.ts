import {
  Courier,
  Merchant,
  PickupTask,
  ActivityEvent,
  Company,
  Shipment,
  AttendanceRecord,
  AppUser
} from '../types';

export const INITIAL_COURIERS: Courier[] = [
  {
    id: 'courier-1',
    name: 'كابتن أحمد سامي',
    code: 'C-101',
    username: 'c101',
    password: '123',
    phone: '01012345678',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    vehicleType: 'motorcycle',
    vehiclePlate: 'ط ص ع 4821',
    zone: 'مدينة نصر ومصر الجديدة',
    status: 'active',
    currentLocationName: 'شارع عباس العقاد، مدينة نصر',
    lat: 30.0570,
    lng: 31.3410,
    activeTasksCount: 2,
    completedTodayCount: 4,
    batteryLevel: 88,
    rating: 4.9
  },
  {
    id: 'courier-2',
    name: 'كابتن محمود إبراهيم',
    code: 'C-102',
    username: 'c102',
    password: '123',
    phone: '01123456789',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    vehicleType: 'van',
    vehiclePlate: 'أ ب ج 9152',
    zone: 'المعادي والمقطم',
    status: 'active',
    currentLocationName: 'دجلة المعادي، شارع 200',
    lat: 29.9620,
    lng: 31.2810,
    activeTasksCount: 1,
    completedTodayCount: 6,
    batteryLevel: 94,
    rating: 4.8
  },
  {
    id: 'courier-3',
    name: 'كابتن خالد عمر',
    code: 'C-103',
    username: 'c103',
    password: '123',
    phone: '01234567890',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
    vehicleType: 'car',
    vehiclePlate: 'س ف ن 3317',
    zone: 'الدقي والمهندسين والزمالك',
    status: 'busy',
    currentLocationName: 'ميدان سفنكس، المهندسين',
    lat: 30.0540,
    lng: 31.2050,
    activeTasksCount: 3,
    completedTodayCount: 3,
    batteryLevel: 72,
    rating: 4.95
  },
  {
    id: 'courier-4',
    name: 'كابتن يوسف عادل',
    code: 'C-104',
    username: 'c104',
    password: '123',
    phone: '01543219876',
    avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80',
    vehicleType: 'motorcycle',
    vehiclePlate: 'ر ق م 1654',
    zone: 'القاهرة الجديدة والتجمع',
    status: 'active',
    currentLocationName: 'شارع التسعين الشمالي، التجمع',
    lat: 30.0210,
    lng: 31.4390,
    activeTasksCount: 1,
    completedTodayCount: 5,
    batteryLevel: 65,
    rating: 4.7
  },
  {
    id: 'courier-5',
    name: 'كابتن طارق عبد الرحمن',
    code: 'C-105',
    username: 'c105',
    password: '123',
    phone: '01099887766',
    avatar: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=150&auto=format&fit=crop&q=80',
    vehicleType: 'van',
    vehiclePlate: 'ي هـ د 7842',
    zone: 'الجيزة والهرم وأكتوبر',
    status: 'offline',
    currentLocationName: 'مخزن الشركة الرئيسي (الهاب)',
    lat: 29.9880,
    lng: 31.3120,
    activeTasksCount: 0,
    completedTodayCount: 8,
    batteryLevel: 100,
    rating: 4.85
  }
];

export const INITIAL_MERCHANTS: Merchant[] = [
  {
    id: 'merch-1',
    name: 'أ/ محمد طارق',
    storeName: 'براند تريند فاشن (Trend Fashion)',
    code: 'M-501',
    phone: '01005544332',
    altPhone: '01199882211',
    city: 'القاهرة',
    zone: 'مدينة نصر ومصر الجديدة',
    address: '24 شارع عباس العقاد - أمام مطعم جاد',
    landmark: 'الدور الثالث شقة 6، مدخل البرج التجاري',
    lat: 30.0566,
    lng: 31.3361,
    category: 'ملابس وأزياء أونلاين',
    notes: 'الشحنات مغلفة بأكياس بولي ميلر وجاهزة بالبوالص المطبوعة',
    totalPickupsCompleted: 48
  },
  {
    id: 'merch-2',
    name: 'م/ سامح عبد الله',
    storeName: 'ديجيتال زون للإلكترونيات (Digital Zone)',
    code: 'M-502',
    phone: '01223344556',
    altPhone: '0233445566',
    city: 'الجيزة',
    zone: 'الدقي والمهندسين والزمالك',
    address: '18 شارع مصدق - متفرع من محيي الدين أبو العز',
    landmark: 'بجوار صيدلية العزبي، برج الأطباء الدور الأول',
    lat: 30.0382,
    lng: 31.2114,
    category: 'إلكترونيات وإكسسوارات هواتف',
    notes: 'يرجى مراجعة بوالص الشاشات بحرص لأنها قابلة للكسر',
    totalPickupsCompleted: 35
  },
  {
    id: 'merch-3',
    name: 'د/ سارة رضوان',
    storeName: 'لافي بيوتي كوزمتكس (Lavy Beauty)',
    code: 'M-503',
    phone: '01144556677',
    city: 'القاهرة',
    zone: 'المعادي والمقطم',
    address: 'شارع 250 المتفرع من شارع النصر، دجلة المعادي',
    landmark: 'فيلا 14 أمام مدرسة المعادي البريطانية',
    lat: 29.9585,
    lng: 31.2764,
    category: 'مستحضرات تجميل وعناية بالبشرة',
    notes: 'الاستلام دائماً بين الساعة 1 ظهراً حتى 4 عصراً',
    totalPickupsCompleted: 62
  },
  {
    id: 'merch-4',
    name: 'أ/ كريم المهدي',
    storeName: 'نيو سبورتس جيم & وير (New Sports)',
    code: 'M-504',
    phone: '01066778899',
    city: 'القاهرة',
    zone: 'القاهرة الجديدة والتجمع',
    address: 'مول سيلفر ستار، الحي الأول - التجمع الخامس',
    landmark: 'الدور الأرضي محل رقم 12',
    lat: 30.0131,
    lng: 31.4289,
    category: 'ملابس رياضية ومكملات غذائية',
    notes: 'طلب بيك أب يومي ثابت بعد العصر',
    totalPickupsCompleted: 29
  },
  {
    id: 'merch-5',
    name: 'أ/ ياسمين عادل',
    storeName: 'هوم ديكور آرت (Home Decor Art)',
    code: 'M-505',
    phone: '01511223344',
    city: 'الجيزة',
    zone: 'الجيزة والهرم وأكتوبر',
    address: '42 شارع فيصل الرئيسي، محطة العشرين',
    landmark: 'أعلى بنك مصر، الدور الثاني',
    lat: 29.9984,
    lng: 31.1712,
    category: 'أدوات منزلية وتحف وديكور',
    notes: 'الطرود كبيرة الحجم تحتاج فان مقفولة',
    totalPickupsCompleted: 19
  },
  {
    id: 'merch-6',
    name: 'أ/ مصطفى غنيم',
    storeName: 'أحذية كازينو الجلدية (Casino Leather)',
    code: 'M-506',
    phone: '01299881122',
    city: 'القاهرة',
    zone: 'مدينة نصر ومصر الجديدة',
    address: '15 ميدان روكسي، مصر الجديدة',
    landmark: 'عمارة كبرى بجوار سينما روكسي',
    lat: 30.0931,
    lng: 31.3149,
    category: 'أحذية ومنتجات جلدية',
    notes: 'الكراتين جاهزة ومختومة بكود الباركود',
    totalPickupsCompleted: 41
  }
];

export const INITIAL_PICKUPS: PickupTask[] = [
  {
    id: 'pickup-1',
    code: 'PK-1081',
    merchantId: 'merch-1',
    merchant: INITIAL_MERCHANTS[0],
    courierId: 'courier-1',
    courier: INITIAL_COURIERS[0],
    createdAt: '2026-11-03 10:15 ص',
    scheduledTime: 'اليوم: 01:00 م - 03:00 م',
    priority: 'urgent',
    expectedParcelsCount: 14,
    actualParcelsCount: 14,
    status: 'picked_up',
    scannedBarcodes: [
      'SHP-984102', 'SHP-984103', 'SHP-984104', 'SHP-984105', 'SHP-984106',
      'SHP-984107', 'SHP-984108', 'SHP-984109', 'SHP-984110', 'SHP-984111',
      'SHP-984112', 'SHP-984113', 'SHP-984114', 'SHP-984115'
    ],
    notes: 'تم فحص الشحنات واستلامها بالكامل، التاجر سلم معها نسخة المنافيست الورقية',
    receiptNumber: 'REC-90412',
    completedAt: '2026-11-03 01:45 م',
    history: [
      {
        id: 'h-1',
        timestamp: '10:15 ص',
        action: 'إنشاء وإسناد البيك أب',
        status: 'assigned',
        note: 'تم إسناد التكليف للكابتن أحمد سامي',
        performedBy: 'مدير العمليات'
      },
      {
        id: 'h-2',
        timestamp: '01:10 م',
        action: 'تحرك المندوب',
        status: 'on_way',
        note: 'الكابتن بدأ التحرك إلى التاجر',
        performedBy: 'كابتن أحمد سامي'
      },
      {
        id: 'h-3',
        timestamp: '01:25 م',
        action: 'الوصول لمقر التاجر',
        status: 'arrived',
        note: 'المندوب وصل لمقر المتجر في عباس العقاد',
        performedBy: 'كابتن أحمد سامي'
      },
      {
        id: 'h-4',
        timestamp: '01:45 م',
        action: 'اكتمال الاستلام وتوقيع التاجر',
        status: 'picked_up',
        note: 'تم مسح 14 شحنة بنجاح وتأكيد الاستلام',
        performedBy: 'كابتن أحمد سامي'
      }
    ]
  },
  {
    id: 'pickup-2',
    code: 'PK-1082',
    merchantId: 'merch-2',
    merchant: INITIAL_MERCHANTS[1],
    courierId: 'courier-3',
    courier: INITIAL_COURIERS[2],
    createdAt: '2026-11-03 11:30 ص',
    scheduledTime: 'اليوم: 02:30 م - 04:30 م',
    priority: 'high',
    expectedParcelsCount: 8,
    actualParcelsCount: 0,
    status: 'arrived',
    scannedBarcodes: [],
    notes: 'شاشات هواتف وسماعات إلكترونية، تم إبلاغ المندوب بضرورة الحذر',
    history: [
      {
        id: 'h-21',
        timestamp: '11:30 ص',
        action: 'إنشاء البيك أب',
        status: 'assigned',
        note: 'إسناد للكابتن خالد عمر',
        performedBy: 'مدير العمليات'
      },
      {
        id: 'h-22',
        timestamp: '02:40 م',
        action: 'في الطريق للتاجر',
        status: 'on_way',
        performedBy: 'كابتن خالد عمر'
      },
      {
        id: 'h-23',
        timestamp: '03:15 م',
        action: 'وصل لمقر التاجر',
        status: 'arrived',
        note: 'الكابتن ينتظر تجهيز آخر طردين من التاجر',
        performedBy: 'كابتن خالد عمر'
      }
    ]
  },
  {
    id: 'pickup-3',
    code: 'PK-1083',
    merchantId: 'merch-3',
    merchant: INITIAL_MERCHANTS[2],
    courierId: 'courier-2',
    courier: INITIAL_COURIERS[1],
    createdAt: '2026-11-03 12:00 م',
    scheduledTime: 'اليوم: 03:00 م - 05:00 م',
    priority: 'normal',
    expectedParcelsCount: 22,
    actualParcelsCount: 0,
    status: 'on_way',
    scannedBarcodes: [],
    notes: 'بيك أب مجمع لمستحضرات تجميل - حجم كراتين متوسط',
    history: [
      {
        id: 'h-31',
        timestamp: '12:00 م',
        action: 'إنشاء التكليف',
        status: 'assigned',
        performedBy: 'مدير العمليات'
      },
      {
        id: 'h-32',
        timestamp: '03:05 م',
        action: 'بدء التحرك نحو دجلة المعادي',
        status: 'on_way',
        performedBy: 'كابتن محمود إبراهيم'
      }
    ]
  },
  {
    id: 'pickup-4',
    code: 'PK-1084',
    merchantId: 'merch-4',
    merchant: INITIAL_MERCHANTS[3],
    courierId: 'courier-4',
    courier: INITIAL_COURIERS[3],
    createdAt: '2026-11-03 01:20 م',
    scheduledTime: 'اليوم: 04:00 م - 06:00 م',
    priority: 'high',
    expectedParcelsCount: 11,
    actualParcelsCount: 0,
    status: 'assigned',
    scannedBarcodes: [],
    notes: 'استلام من متجر نيو سبورتس داخل المول، التواصل مع أ/ كريم',
    history: [
      {
        id: 'h-41',
        timestamp: '01:20 م',
        action: 'إسناد جديد للمندوب',
        status: 'assigned',
        note: 'إسناد لكابتن يوسف عادل',
        performedBy: 'مدير العمليات'
      }
    ]
  },
  {
    id: 'pickup-5',
    code: 'PK-1085',
    merchantId: 'merch-5',
    merchant: INITIAL_MERCHANTS[4],
    courierId: null,
    courier: null,
    createdAt: '2026-11-03 02:00 م',
    scheduledTime: 'اليوم: 05:00 م - 07:00 م',
    priority: 'normal',
    expectedParcelsCount: 16,
    actualParcelsCount: 0,
    status: 'pending',
    scannedBarcodes: [],
    notes: 'يحتاج سيارة فان لأن الصناديق تحتوي على مرايات وديكورات زجاجية',
    history: [
      {
        id: 'h-51',
        timestamp: '02:00 م',
        action: 'طلب بيك أب جديد في انتظار التعيين للمندوب',
        status: 'pending',
        performedBy: 'نظام الاستقبال'
      }
    ]
  },
  {
    id: 'pickup-6',
    code: 'PK-1086',
    merchantId: 'merch-6',
    merchant: INITIAL_MERCHANTS[5],
    courierId: 'courier-1',
    courier: INITIAL_COURIERS[0],
    createdAt: '2026-11-03 09:30 ص',
    scheduledTime: 'اليوم: 11:00 ص - 01:00 م',
    priority: 'normal',
    expectedParcelsCount: 9,
    actualParcelsCount: 9,
    status: 'delivered_to_hub',
    scannedBarcodes: ['SHP-77101', 'SHP-77102', 'SHP-77103', 'SHP-77104', 'SHP-77105', 'SHP-77106', 'SHP-77107', 'SHP-77108', 'SHP-77109'],
    receiptNumber: 'REC-90399',
    completedAt: '2026-11-03 12:15 م',
    deliveredToHubAt: '2026-11-03 01:00 م',
    notes: 'تم استلام الشحنات وتوريدها لمخزن ومقر شركة الشحن الرئيسي',
    history: [
      {
        id: 'h-61',
        timestamp: '09:30 ص',
        action: 'إسناد البيك أب',
        status: 'assigned',
        performedBy: 'مدير العمليات'
      },
      {
        id: 'h-62',
        timestamp: '12:15 م',
        action: 'تم السحب من المتجر',
        status: 'picked_up',
        performedBy: 'كابتن أحمد سامي'
      },
      {
        id: 'h-63',
        timestamp: '01:00 م',
        action: 'تم التوريد لمقر ومخزن الشركة (الهاب)',
        status: 'delivered_to_hub',
        note: 'تم فحص الشحنات من مسؤول المخزن وتأكيد الاستلام',
        performedBy: 'مسؤول المخزن'
      }
    ]
  }
];

export const INITIAL_ACTIVITY_LOG: ActivityEvent[] = [
  {
    id: 'act-1',
    timestamp: 'منذ دقيقة',
    type: 'status_change',
    courierName: 'كابتن خالد عمر',
    merchantName: 'ديجيتال زون للإلكترونيات',
    taskCode: 'PK-1082',
    title: 'وصل المندوب لمقر التاجر',
    details: 'الكابتن وصل إلى شارع مصدق بالمهندسين وجاري بدء فحص الطرود'
  },
  {
    id: 'act-2',
    timestamp: 'منذ 15 دقيقة',
    type: 'status_change',
    courierName: 'كابتن محمود إبراهيم',
    merchantName: 'لافي بيوتي كوزمتكس',
    taskCode: 'PK-1083',
    title: 'المندوب في الطريق للتاجر',
    details: 'بدأ التحرك من المعادي باتجاه شارع 250 دجلة المعادي'
  },
  {
    id: 'act-3',
    timestamp: 'منذ 45 دقيقة',
    type: 'completed',
    courierName: 'كابتن أحمد سامي',
    merchantName: 'براند تريند فاشن',
    taskCode: 'PK-1081',
    title: 'تم سحب 14 شحنة بنجاح ✅',
    details: 'أحمد سامي أكمل فحص الشحنات وتوقيع التاجر إلكترونياً برقم إيصال REC-90412'
  },
  {
    id: 'act-4',
    timestamp: 'منذ ساعة',
    type: 'dispatch',
    courierName: 'كابتن يوسف عادل',
    merchantName: 'نيو سبورتس جيم & وير',
    taskCode: 'PK-1084',
    title: 'إسناد عنوان بيك أب جديد 📦',
    details: 'تم إرسال عنوان مول سيلفر ستار بالتجمع للمندوب يوسف عادل'
  }
];

export const COVERAGE_ZONES = [
  'مدينة نصر ومصر الجديدة',
  'المعادي والمقطم',
  'الدقي والمهندسين والزمالك',
  'القاهرة الجديدة والتجمع',
  'الجيزة والهرم وأكتوبر',
  'وسط البلد وشبرا',
  'الشروق وبدر والعبور',
  'حلوان و15 مايو'
];

export const INITIAL_COMPANIES: Company[] = [
  {
    id: 'comp-1',
    name: 'شركة أمازون إكسبرس للتجارة',
    username: 'amazon',
    password: '123',
    phone: '01011112222',
    trackingPrefix: 'AMZ-',
    nextSequence: 10004,
    isActive: true,
    createdAt: '2026-11-01'
  },
  {
    id: 'comp-2',
    name: 'شيب فاست ستورز (ShipFast)',
    username: 'shipfast',
    password: '123',
    phone: '01122223333',
    trackingPrefix: 'SHP-',
    nextSequence: 20003,
    isActive: true,
    createdAt: '2026-11-02'
  },
  {
    id: 'comp-3',
    name: 'نون ماركت لوجستيكس',
    username: 'noon',
    password: '123',
    phone: '01233334444',
    trackingPrefix: 'NON-',
    nextSequence: 30002,
    isActive: true,
    createdAt: '2026-11-03'
  }
];

export const INITIAL_SHIPMENTS: Shipment[] = [
  {
    id: 'ship-1',
    trackingNumber: 'AMZ-10001',
    companyId: 'comp-1',
    companyName: 'شركة أمازون إكسبرس للتجارة',
    senderName: 'أمازون إكسبرس - مخزن العبور',
    senderPhone: '01011112222',
    recipientName: 'أحمد محمد عبد العزيز',
    recipientPhone: '01098765432',
    recipientAddress: '14 شارع عباس العقاد، الدور الثالث، شقة 5',
    zone: 'مدينة نصر ومصر الجديدة',
    city: 'القاهرة',
    codAmount: 1450,
    shippingFee: 65,
    weightKg: 2.5,
    piecesCount: 2,
    productDescription: 'حذاء رياضي + جاكيت شتوي',
    status: 'out_for_delivery',
    courierId: 'courier-1',
    courierName: 'كابتن أحمد سامي',
    warehouseBin: 'A-12',
    notes: 'الاتصال قبل الوصول بنصف ساعة',
    createdAt: '2026-12-04 10:15 ص',
    updatedAt: '2026-12-04 11:30 ص'
  },
  {
    id: 'ship-2',
    trackingNumber: 'AMZ-10002',
    companyId: 'comp-1',
    companyName: 'شركة أمازون إكسبرس للتجارة',
    senderName: 'أمازون إكسبرس - مخزن العبور',
    senderPhone: '01011112222',
    recipientName: 'ندى حسام الدين',
    recipientPhone: '01122334488',
    recipientAddress: '28 شارع 9، المعادي الجديدة',
    zone: 'المعادي والمقطم',
    city: 'القاهرة',
    codAmount: 820,
    shippingFee: 55,
    weightKg: 1.2,
    piecesCount: 1,
    productDescription: 'مستحضرات عناية بالبشرة',
    status: 'in_warehouse',
    courierId: 'courier-2',
    courierName: 'كابتن محمود إبراهيم',
    warehouseBin: 'B-04',
    notes: 'تغليف زجاجي قابل للكسر',
    createdAt: '2026-12-04 09:40 ص',
    updatedAt: '2026-12-04 12:10 م'
  },
  {
    id: 'ship-3',
    trackingNumber: 'SHP-20001',
    companyId: 'comp-2',
    companyName: 'شيب فاست ستورز (ShipFast)',
    senderName: 'شيب فاست - فرع المهندسين',
    senderPhone: '01122223333',
    recipientName: 'كريم أشرف منصور',
    recipientPhone: '01244556677',
    recipientAddress: '10 شارع جامعة الدول العربية، المهندسين',
    zone: 'الدقي والمهندسين والزمالك',
    city: 'الجيزة',
    codAmount: 2300,
    shippingFee: 70,
    weightKg: 3.0,
    piecesCount: 1,
    productDescription: 'سماعة بلوتوث احترافية',
    status: 'delivered',
    courierId: 'courier-3',
    courierName: 'كابتن خالد عمر',
    warehouseBin: 'C-01',
    notes: 'تم التحصيل بالكامل',
    createdAt: '2026-12-03 02:15 م',
    updatedAt: '2026-12-04 01:05 م'
  },
  {
    id: 'ship-4',
    trackingNumber: 'SHP-20002',
    companyId: 'comp-2',
    companyName: 'شيب فاست ستورز (ShipFast)',
    senderName: 'شيب فاست - فرع المهندسين',
    senderPhone: '01122223333',
    recipientName: 'مريم طارق سليم',
    recipientPhone: '01599887711',
    recipientAddress: 'كمبوند ماونتن فيو، التجمع الخامس',
    zone: 'القاهرة الجديدة والتجمع',
    city: 'القاهرة',
    codAmount: 650,
    shippingFee: 60,
    weightKg: 0.9,
    piecesCount: 1,
    productDescription: 'طقم إكسسوارات هدية',
    status: 'pending_pickup',
    courierId: 'courier-4',
    courierName: 'كابتن يوسف عادل',
    warehouseBin: '',
    notes: 'جاهزة للسحب من مقر الشركة',
    createdAt: '2026-12-04 01:20 م',
    updatedAt: '2026-12-04 01:20 م'
  },
  {
    id: 'ship-5',
    trackingNumber: 'NON-30001',
    companyId: 'comp-3',
    companyName: 'نون ماركت لوجستيكس',
    senderName: 'نون ماركت - وسط البلد',
    senderPhone: '01233334444',
    recipientName: 'ياسر عبد الفتاح',
    recipientPhone: '01077665544',
    recipientAddress: '55 شارع فيصل الرئيسي، محطة المطبعة',
    zone: 'الجيزة والهرم وأكتوبر',
    city: 'الجيزة',
    codAmount: 1180,
    shippingFee: 65,
    weightKg: 4.1,
    piecesCount: 3,
    productDescription: 'أدوات منزلية ومطبخ',
    status: 'in_warehouse',
    courierId: 'courier-5',
    courierName: 'كابتن طارق عبد الرحمن',
    warehouseBin: 'D-08',
    notes: 'تم الفرز وجاهزة للتسليم',
    createdAt: '2026-12-04 11:00 ص',
    updatedAt: '2026-12-04 12:45 م'
  }
];

const TODAY_ISO = new Date().toISOString().slice(0, 10);

export const INITIAL_ATTENDANCE: AttendanceRecord[] = [
  {
    id: 'att-1',
    personId: 'courier-1',
    personName: 'كابتن أحمد سامي',
    personRole: 'courier',
    date: TODAY_ISO,
    checkInTime: '08:55 ص',
    status: 'present',
    zone: 'مدينة نصر ومصر الجديدة',
    notes: 'حضور في الموعد واستلام خط السير'
  },
  {
    id: 'att-2',
    personId: 'courier-2',
    personName: 'كابتن محمود إبراهيم',
    personRole: 'courier',
    date: TODAY_ISO,
    checkInTime: '09:02 ص',
    status: 'present',
    zone: 'المعادي والمقطم',
    notes: 'فان مجهزة'
  },
  {
    id: 'att-3',
    personId: 'courier-3',
    personName: 'كابتن خالد عمر',
    personRole: 'courier',
    date: TODAY_ISO,
    checkInTime: '09:28 ص',
    status: 'late',
    zone: 'الدقي والمهندسين والزمالك',
    notes: 'تأخير زحام مروري'
  },
  {
    id: 'att-4',
    personId: 'courier-4',
    personName: 'كابتن يوسف عادل',
    personRole: 'courier',
    date: TODAY_ISO,
    checkInTime: '08:48 ص',
    status: 'present',
    zone: 'القاهرة الجديدة والتجمع'
  },
  {
    id: 'att-5',
    personId: 'courier-5',
    personName: 'كابتن طارق عبد الرحمن',
    personRole: 'courier',
    date: TODAY_ISO,
    status: 'leave',
    zone: 'الجيزة والهرم وأكتوبر',
    notes: 'إجازة أسبوعية معتمدة'
  }
];

export const INITIAL_APP_USERS: AppUser[] = [
  {
    id: 'usr-1',
    fullName: 'المالك / مدير العمليات العام',
    username: 'admin',
    password: '1234',
    phone: '01000000000',
    role: 'admin',
    zone: 'المركز الرئيسي',
    isActive: true,
    createdAt: '2026-11-01'
  },
  {
    id: 'usr-2',
    fullName: 'أ/ مروان حسني (مسؤول التشغيل)',
    username: 'dispatcher1',
    password: '123',
    phone: '01022334455',
    role: 'dispatcher',
    zone: 'القاهرة الكبرى',
    isActive: true,
    createdAt: '2026-11-05'
  },
  {
    id: 'usr-3',
    fullName: 'أ/ سامي جابر (أمين المخزن والهاب)',
    username: 'warehouse1',
    password: '123',
    phone: '01133445566',
    role: 'warehouse',
    zone: 'مخزن الهاب الرئيسي',
    isActive: true,
    createdAt: '2026-11-10'
  }
];

