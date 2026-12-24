import { getDb, type Doc } from './db.ts';

export const BUS_IMAGES = {
  orange: '/src/assets/images/bus_orange_sleeper_1798014610809.jpg',
  kaveri: '/src/assets/images/bus_kaveri_emerald_1798014610903.jpg',
  morningstar: '/src/assets/images/bus_morningstar_blue_1798014611765.jpg',
  vrl: '/src/assets/images/bus_vrl_gold_1798014611921.jpg',
  interior: '/src/assets/images/bus_interior_sleeper_1798014610687.jpg',
  hero: '/src/assets/images/hero_busgo_coach_1798014609891.jpg',
};

function formatYmd(offsetDays: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildSeatTemplate(layoutType: 'sleeper' | 'seater' | 'sleeper_seater', basePrice: number) {
  const seats: Array<{
    seatNumber: string;
    deck: 'lower' | 'upper';
    row: number;
    col: number;
    type: 'sleeper' | 'seater';
    price: number;
    isLadies: boolean;
  }> = [];

  if (layoutType === 'sleeper') {
    // 18 lower + 12 upper = 30 sleeper berths
    for (let r = 1; r <= 6; r++) {
      // Lower deck: A (single left), B & C (double right)
      seats.push({ seatNumber: `L${r}A`, deck: 'lower', row: r, col: 0, type: 'sleeper', price: basePrice + 80, isLadies: r === 1 });
      seats.push({ seatNumber: `L${r}B`, deck: 'lower', row: r, col: 2, type: 'sleeper', price: basePrice, isLadies: r === 2 });
      seats.push({ seatNumber: `L${r}C`, deck: 'lower', row: r, col: 3, type: 'sleeper', price: basePrice + 40, isLadies: r === 2 });
      // Upper deck
      seats.push({ seatNumber: `U${r}A`, deck: 'upper', row: r, col: 0, type: 'sleeper', price: basePrice, isLadies: r === 1 });
      seats.push({ seatNumber: `U${r}B`, deck: 'upper', row: r, col: 2, type: 'sleeper', price: basePrice - 60, isLadies: false });
      seats.push({ seatNumber: `U${r}C`, deck: 'upper', row: r, col: 3, type: 'sleeper', price: basePrice - 40, isLadies: false });
    }
  } else if (layoutType === 'seater') {
    // 2x2 executive seater: 9 rows = 36 seats (A1, B1, C1, D1...)
    const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
    rows.forEach((letter, idx) => {
      seats.push({ seatNumber: `${letter}1`, deck: 'lower', row: idx + 1, col: 0, type: 'seater', price: basePrice + (idx === 0 ? 50 : 0), isLadies: idx === 1 });
      seats.push({ seatNumber: `${letter}2`, deck: 'lower', row: idx + 1, col: 1, type: 'seater', price: basePrice, isLadies: idx === 1 });
      seats.push({ seatNumber: `${letter}3`, deck: 'lower', row: idx + 1, col: 3, type: 'seater', price: basePrice, isLadies: false });
      seats.push({ seatNumber: `${letter}4`, deck: 'lower', row: idx + 1, col: 4, type: 'seater', price: basePrice + (idx === 0 ? 50 : 0), isLadies: false });
    });
  } else {
    // Sleeper + Seater hybrid
    const seatRows = ['A', 'B', 'C', 'D', 'E'];
    seatRows.forEach((letter, idx) => {
      seats.push({ seatNumber: `${letter}1`, deck: 'lower', row: idx + 1, col: 0, type: 'seater', price: basePrice, isLadies: idx === 0 });
      seats.push({ seatNumber: `${letter}2`, deck: 'lower', row: idx + 1, col: 1, type: 'seater', price: basePrice - 30, isLadies: idx === 0 });
      seats.push({ seatNumber: `${letter}3`, deck: 'lower', row: idx + 1, col: 3, type: 'seater', price: basePrice - 30, isLadies: false });
      seats.push({ seatNumber: `${letter}4`, deck: 'lower', row: idx + 1, col: 4, type: 'seater', price: basePrice, isLadies: false });
    });
    for (let r = 1; r <= 4; r++) {
      seats.push({ seatNumber: `U${r}A`, deck: 'upper', row: r, col: 0, type: 'sleeper', price: basePrice + 220, isLadies: r === 1 });
      seats.push({ seatNumber: `U${r}B`, deck: 'upper', row: r, col: 2, type: 'sleeper', price: basePrice + 180, isLadies: false });
      seats.push({ seatNumber: `U${r}C`, deck: 'upper', row: r, col: 3, type: 'sleeper', price: basePrice + 180, isLadies: false });
    }
  }
  return seats;
}

export async function seedDatabaseIfEmpty() {
  const db = getDb();
  const busCount = await db.buses.countDocuments();
  if (busCount > 0) return;

  console.log('[BusGo Seed] Seeding buses, routes, schedules, seats, offers, coupons, and reviews...');

  const buses: Doc[] = [
    {
      _id: 'bus_orange_01',
      operatorName: 'Orange Tours & Travels',
      busName: 'Volvo 9600 Multi-Axle Sleeper',
      registrationNumber: 'TS09UB4821',
      busType: 'AC Sleeper (2+1)',
      isAC: true,
      layoutType: 'sleeper',
      totalSeats: 36,
      imageUrl: BUS_IMAGES.orange,
      amenities: ['Wi-Fi', 'Charging Point', 'Blanket', 'Water Bottle', 'Live Tracking', 'Reading Light'],
      rating: 4.8,
      reviewCount: 642,
      pickTag: 'Top Rated',
      accentColor: '#EA580C',
      isActive: true,
      createdAt: new Date(),
    },
    {
      _id: 'bus_kaveri_02',
      operatorName: 'Kaveri Travels',
      busName: 'Scania Metrolink Executive AC',
      registrationNumber: 'AP26TD9912',
      busType: 'AC Seater (2+2)',
      isAC: true,
      layoutType: 'seater',
      totalSeats: 36,
      imageUrl: BUS_IMAGES.kaveri,
      amenities: ['Charging Point', 'Water Bottle', 'Live Tracking', 'CCTV', 'Emergency Exit'],
      rating: 4.7,
      reviewCount: 518,
      pickTag: 'Most Popular',
      accentColor: '#059669',
      isActive: true,
      createdAt: new Date(),
    },
    {
      _id: 'bus_morningstar_03',
      operatorName: 'Morning Star Travels',
      busName: 'Mercedes-Benz Glider Lounge',
      registrationNumber: 'AP39WK7704',
      busType: 'AC Sleeper / Seater',
      isAC: true,
      layoutType: 'sleeper_seater',
      totalSeats: 32,
      imageUrl: BUS_IMAGES.morningstar,
      amenities: ['Wi-Fi', 'Charging Point', 'Snacks', 'Water Bottle', 'Blanket', 'Live Tracking'],
      rating: 4.6,
      reviewCount: 409,
      pickTag: 'Premium Comfort',
      accentColor: '#1D4ED8',
      isActive: true,
      createdAt: new Date(),
    },
    {
      _id: 'bus_vrl_04',
      operatorName: 'VRL Travels',
      busName: 'Gold Class I-Shift Sleeper',
      registrationNumber: 'KA25D8820',
      busType: 'AC Sleeper (2+1)',
      isAC: true,
      layoutType: 'sleeper',
      totalSeats: 36,
      imageUrl: BUS_IMAGES.vrl,
      amenities: ['Charging Point', 'Blanket', 'Pillow', 'Live Tracking', 'Reading Light'],
      rating: 4.7,
      reviewCount: 834,
      pickTag: 'Recommended',
      accentColor: '#B45309',
      isActive: true,
      createdAt: new Date(),
    },
    {
      _id: 'bus_intrcity_05',
      operatorName: 'IntrCity SmartBus',
      busName: 'SmartLounge AC Sleeper',
      registrationNumber: 'TN01BH5531',
      busType: 'AC Sleeper (2+1)',
      isAC: true,
      layoutType: 'sleeper',
      totalSeats: 36,
      imageUrl: BUS_IMAGES.interior,
      amenities: ['Washroom', 'Wi-Fi', 'Boarding Lounge', 'Charging Point', 'Live Tracking', 'Blanket'],
      rating: 4.8,
      reviewCount: 920,
      pickTag: 'Best Value',
      accentColor: '#0F766E',
      isActive: true,
      createdAt: new Date(),
    },
    {
      _id: 'bus_apsrtc_06',
      operatorName: 'APSRTC Garuda Plus',
      busName: 'Express Intercity Seater',
      registrationNumber: 'AP28Z4120',
      busType: 'AC Seater (2+2)',
      isAC: true,
      layoutType: 'seater',
      totalSeats: 36,
      imageUrl: BUS_IMAGES.kaveri,
      amenities: ['Charging Point', 'Water Bottle', 'Live Tracking', 'Emergency Exit'],
      rating: 4.4,
      reviewCount: 1120,
      pickTag: 'Budget Friendly',
      accentColor: '#0D9488',
      isActive: true,
      createdAt: new Date(),
    },
    {
      _id: 'bus_srs_07',
      operatorName: 'SRS Travels',
      busName: 'BharatBenz Non-AC Sleeper',
      registrationNumber: 'KA01AG3398',
      busType: 'Non-AC Seater (2+2)',
      isAC: false,
      layoutType: 'seater',
      totalSeats: 36,
      imageUrl: BUS_IMAGES.orange,
      amenities: ['Charging Point', 'Reading Light', 'Live Tracking'],
      rating: 4.2,
      reviewCount: 387,
      pickTag: 'Budget Friendly',
      accentColor: '#475569',
      isActive: true,
      createdAt: new Date(),
    },
    {
      _id: 'bus_kallada_08',
      operatorName: 'Kallada Travels',
      busName: 'B11R Royal Sleeper',
      registrationNumber: 'KL07CM6102',
      busType: 'AC Sleeper (2+1)',
      isAC: true,
      layoutType: 'sleeper',
      totalSeats: 36,
      imageUrl: BUS_IMAGES.morningstar,
      amenities: ['Wi-Fi', 'Charging Point', 'Blanket', 'Pillow', 'Water Bottle', 'Live Tracking'],
      rating: 4.6,
      reviewCount: 576,
      pickTag: 'Top Rated',
      accentColor: '#2563EB',
      isActive: true,
      createdAt: new Date(),
    },
  ];
  await db.buses.insertMany(buses);

  const routes: Doc[] = [
    {
      _id: 'route_nel_tir',
      from: 'Nellore',
      to: 'Tirupati',
      distanceKm: 138,
      durationMinutes: 195,
      boardingPoints: ['Nellore Bus Stand (Atmakur)', 'VRC Centre', 'Muthukur Gate', 'Naidupeta Bypass'],
      droppingPoints: ['Gudur Junction', 'Srikalahasti Bypass', 'Renigunta Station', 'Tirupati Central Bus Stand'],
      stops: [
        { name: 'Nellore', lat: 14.4426, lng: 79.9865, km: 0, etaOffsetMin: 0 },
        { name: 'Gudur', lat: 14.1463, lng: 79.8504, km: 40, etaOffsetMin: 50 },
        { name: 'Naidupeta', lat: 13.9039, lng: 79.8998, km: 72, etaOffsetMin: 95 },
        { name: 'Srikalahasti', lat: 13.7498, lng: 79.7037, km: 103, etaOffsetMin: 145 },
        { name: 'Tirupati', lat: 13.6288, lng: 79.4192, km: 138, etaOffsetMin: 195 },
      ],
      isPopular: true,
    },
    {
      _id: 'route_tir_nel',
      from: 'Tirupati',
      to: 'Nellore',
      distanceKm: 138,
      durationMinutes: 190,
      boardingPoints: ['Tirupati Central Bus Stand', 'Alipiri Circle', 'Renigunta Junction'],
      droppingPoints: ['Naidupeta Bypass', 'Gudur Junction', 'Nellore VRC Centre', 'Nellore Bus Stand'],
      stops: [
        { name: 'Tirupati', lat: 13.6288, lng: 79.4192, km: 0, etaOffsetMin: 0 },
        { name: 'Srikalahasti', lat: 13.7498, lng: 79.7037, km: 35, etaOffsetMin: 48 },
        { name: 'Naidupeta', lat: 13.9039, lng: 79.8998, km: 66, etaOffsetMin: 92 },
        { name: 'Gudur', lat: 14.1463, lng: 79.8504, km: 98, etaOffsetMin: 140 },
        { name: 'Nellore', lat: 14.4426, lng: 79.9865, km: 138, etaOffsetMin: 190 },
      ],
      isPopular: true,
    },
    {
      _id: 'route_hyd_blr',
      from: 'Hyderabad',
      to: 'Bengaluru',
      distanceKm: 575,
      durationMinutes: 540,
      boardingPoints: ['Kukatpally', 'Ameerpet', 'Lakdikapul', 'Shamshabad Airport Exit'],
      droppingPoints: ['Yelahanka', 'Hebbal', 'Majestic', 'Electronic City'],
      stops: [
        { name: 'Hyderabad', lat: 17.385, lng: 78.4867, km: 0, etaOffsetMin: 0 },
        { name: 'Kurnool', lat: 15.8281, lng: 78.0373, km: 215, etaOffsetMin: 205 },
        { name: 'Anantapur', lat: 14.6819, lng: 77.6006, km: 360, etaOffsetMin: 340 },
        { name: 'Chikkaballapur', lat: 13.4355, lng: 77.7315, km: 515, etaOffsetMin: 485 },
        { name: 'Bengaluru', lat: 12.9716, lng: 77.5946, km: 575, etaOffsetMin: 540 },
      ],
      isPopular: true,
    },
    {
      _id: 'route_blr_hyd',
      from: 'Bengaluru',
      to: 'Hyderabad',
      distanceKm: 575,
      durationMinutes: 530,
      boardingPoints: ['Silk Board', 'Majestic', 'Hebbal', 'Devanahalli'],
      droppingPoints: ['Jadcherla', 'Shamshabad', 'Mehdipatnam', 'Kukatpally'],
      stops: [
        { name: 'Bengaluru', lat: 12.9716, lng: 77.5946, km: 0, etaOffsetMin: 0 },
        { name: 'Anantapur', lat: 14.6819, lng: 77.6006, km: 215, etaOffsetMin: 200 },
        { name: 'Kurnool', lat: 15.8281, lng: 78.0373, km: 360, etaOffsetMin: 335 },
        { name: 'Hyderabad', lat: 17.385, lng: 78.4867, km: 575, etaOffsetMin: 530 },
      ],
      isPopular: true,
    },
    {
      _id: 'route_che_vij',
      from: 'Chennai',
      to: 'Vijayawada',
      distanceKm: 455,
      durationMinutes: 465,
      boardingPoints: ['Koyambedu Omni Bus Stand', 'Madhavaram', 'Red Hills'],
      droppingPoints: ['Ongole Bypass', 'Guntur', 'Benz Circle Vijayawada'],
      stops: [
        { name: 'Chennai', lat: 13.0827, lng: 80.2707, km: 0, etaOffsetMin: 0 },
        { name: 'Nellore', lat: 14.4426, lng: 79.9865, km: 175, etaOffsetMin: 185 },
        { name: 'Ongole', lat: 15.5057, lng: 80.0499, km: 300, etaOffsetMin: 315 },
        { name: 'Guntur', lat: 16.3067, lng: 80.4365, km: 420, etaOffsetMin: 430 },
        { name: 'Vijayawada', lat: 16.5062, lng: 80.648, km: 455, etaOffsetMin: 465 },
      ],
      isPopular: true,
    },
    {
      _id: 'route_nel_hyd',
      from: 'Nellore',
      to: 'Hyderabad',
      distanceKm: 465,
      durationMinutes: 480,
      boardingPoints: ['Nellore Bus Stand', 'VRC Centre', 'Atmakur Bus Stand', 'Kavali Bypass'],
      droppingPoints: ['Dilsukhnagar', 'LB Nagar', 'Ameerpet', 'Kukatpally'],
      stops: [
        { name: 'Nellore', lat: 14.4426, lng: 79.9865, km: 0, etaOffsetMin: 0 },
        { name: 'Ongole', lat: 15.5057, lng: 80.0499, km: 130, etaOffsetMin: 135 },
        { name: 'Addanki', lat: 15.8117, lng: 79.9736, km: 175, etaOffsetMin: 185 },
        { name: 'Nalgonda', lat: 17.0575, lng: 79.2684, km: 360, etaOffsetMin: 375 },
        { name: 'Hyderabad', lat: 17.385, lng: 78.4867, km: 465, etaOffsetMin: 480 },
      ],
      isPopular: true,
    },
    {
      _id: 'route_tir_hyd',
      from: 'Tirupati',
      to: 'Hyderabad',
      distanceKm: 555,
      durationMinutes: 585,
      boardingPoints: ['Tirupati Central Bus Stand', 'Alipiri', 'Renigunta'],
      droppingPoints: ['LB Nagar', 'Ameerpet', 'Miyapur'],
      stops: [
        { name: 'Tirupati', lat: 13.6288, lng: 79.4192, km: 0, etaOffsetMin: 0 },
        { name: 'Kadapa', lat: 14.4673, lng: 78.8242, km: 140, etaOffsetMin: 150 },
        { name: 'Kurnool', lat: 15.8281, lng: 78.0373, km: 345, etaOffsetMin: 365 },
        { name: 'Hyderabad', lat: 17.385, lng: 78.4867, km: 555, etaOffsetMin: 585 },
      ],
      isPopular: false,
    },
    {
      _id: 'route_blr_koc',
      from: 'Bengaluru',
      to: 'Kochi',
      distanceKm: 560,
      durationMinutes: 570,
      boardingPoints: ['Madiwala', 'Silk Board', 'Electronic City', 'Hosur'],
      droppingPoints: ['Palakkad', 'Thrissur', 'Edappally', 'Vyttila Hub'],
      stops: [
        { name: 'Bengaluru', lat: 12.9716, lng: 77.5946, km: 0, etaOffsetMin: 0 },
        { name: 'Salem', lat: 11.6643, lng: 78.146, km: 200, etaOffsetMin: 210 },
        { name: 'Coimbatore', lat: 11.0168, lng: 76.9558, km: 365, etaOffsetMin: 375 },
        { name: 'Thrissur', lat: 10.5276, lng: 76.2144, km: 490, etaOffsetMin: 495 },
        { name: 'Kochi', lat: 9.9312, lng: 76.2673, km: 560, etaOffsetMin: 570 },
      ],
      isPopular: true,
    },
    {
      _id: 'route_vzg_hyd',
      from: 'Visakhapatnam',
      to: 'Hyderabad',
      distanceKm: 620,
      durationMinutes: 630,
      boardingPoints: ['RTC Complex', 'Gajuwaka', 'Anakapalle'],
      droppingPoints: ['Uppal', 'Secunderabad', 'Ameerpet', 'Gachibowli'],
      stops: [
        { name: 'Visakhapatnam', lat: 17.6868, lng: 83.2185, km: 0, etaOffsetMin: 0 },
        { name: 'Rajahmundry', lat: 17.0005, lng: 81.804, km: 200, etaOffsetMin: 210 },
        { name: 'Vijayawada', lat: 16.5062, lng: 80.648, km: 350, etaOffsetMin: 360 },
        { name: 'Hyderabad', lat: 17.385, lng: 78.4867, km: 620, etaOffsetMin: 630 },
      ],
      isPopular: false,
    },
    {
      _id: 'route_che_mad',
      from: 'Chennai',
      to: 'Madurai',
      distanceKm: 462,
      durationMinutes: 460,
      boardingPoints: ['Kilambakkam KCBT', 'Perungalathur', 'Tambaram'],
      droppingPoints: ['Trichy Bypass', 'Mattuthavani Bus Stand', 'Periyar'],
      stops: [
        { name: 'Chennai', lat: 13.0827, lng: 80.2707, km: 0, etaOffsetMin: 0 },
        { name: 'Villupuram', lat: 11.9401, lng: 79.4861, km: 160, etaOffsetMin: 165 },
        { name: 'Tiruchirappalli', lat: 10.7905, lng: 78.7047, km: 330, etaOffsetMin: 325 },
        { name: 'Madurai', lat: 9.9252, lng: 78.1198, km: 462, etaOffsetMin: 460 },
      ],
      isPopular: true,
    },
  ];
  await db.routes.insertMany(routes);

  // Schedule templates across routes
  const routeScheduleConfigs: Array<{ routeId: string; busId: string; dep: string; arr: string; price: number }> = [
    // Nellore -> Tirupati (4 buses)
    { routeId: 'route_nel_tir', busId: 'bus_orange_01', dep: '06:30', arr: '09:45', price: 490 },
    { routeId: 'route_nel_tir', busId: 'bus_kaveri_02', dep: '09:15', arr: '12:30', price: 360 },
    { routeId: 'route_nel_tir', busId: 'bus_morningstar_03', dep: '14:00', arr: '17:15', price: 440 },
    { routeId: 'route_nel_tir', busId: 'bus_apsrtc_06', dep: '18:45', arr: '22:00', price: 295 },
    // Tirupati -> Nellore
    { routeId: 'route_tir_nel', busId: 'bus_kaveri_02', dep: '07:00', arr: '10:10', price: 360 },
    { routeId: 'route_tir_nel', busId: 'bus_orange_01', dep: '16:30', arr: '19:40', price: 490 },
    // Hyderabad -> Bengaluru (4 buses)
    { routeId: 'route_hyd_blr', busId: 'bus_orange_01', dep: '21:15', arr: '06:15', price: 1450 },
    { routeId: 'route_hyd_blr', busId: 'bus_vrl_04', dep: '21:45', arr: '06:45', price: 1320 },
    { routeId: 'route_hyd_blr', busId: 'bus_intrcity_05', dep: '22:30', arr: '07:30', price: 1290 },
    { routeId: 'route_hyd_blr', busId: 'bus_srs_07', dep: '20:00', arr: '05:30', price: 890 },
    // Bengaluru -> Hyderabad
    { routeId: 'route_blr_hyd', busId: 'bus_vrl_04', dep: '21:30', arr: '06:20', price: 1350 },
    { routeId: 'route_blr_hyd', busId: 'bus_morningstar_03', dep: '22:15', arr: '07:05', price: 1180 },
    // Chennai -> Vijayawada
    { routeId: 'route_che_vij', busId: 'bus_kaveri_02', dep: '21:00', arr: '04:45', price: 980 },
    { routeId: 'route_che_vij', busId: 'bus_intrcity_05', dep: '22:00', arr: '05:45', price: 1190 },
    { routeId: 'route_che_vij', busId: 'bus_apsrtc_06', dep: '10:30', arr: '18:15', price: 790 },
    // Nellore -> Hyderabad
    { routeId: 'route_nel_hyd', busId: 'bus_orange_01', dep: '20:30', arr: '04:30', price: 1180 },
    { routeId: 'route_nel_hyd', busId: 'bus_morningstar_03', dep: '21:15', arr: '05:15', price: 990 },
    { routeId: 'route_nel_hyd', busId: 'bus_intrcity_05', dep: '22:00', arr: '06:00', price: 1120 },
    // Tirupati -> Hyderabad
    { routeId: 'route_tir_hyd', busId: 'bus_vrl_04', dep: '19:45', arr: '05:30', price: 1250 },
    { routeId: 'route_tir_hyd', busId: 'bus_orange_01', dep: '20:30', arr: '06:15', price: 1380 },
    // Bengaluru -> Kochi
    { routeId: 'route_blr_koc', busId: 'bus_kallada_08', dep: '20:45', arr: '06:15', price: 1420 },
    { routeId: 'route_blr_koc', busId: 'bus_intrcity_05', dep: '21:30', arr: '07:00', price: 1310 },
    // Visakhapatnam -> Hyderabad
    { routeId: 'route_vzg_hyd', busId: 'bus_orange_01', dep: '19:00', arr: '05:30', price: 1520 },
    { routeId: 'route_vzg_hyd', busId: 'bus_vrl_04', dep: '20:00', arr: '06:30', price: 1380 },
    // Chennai -> Madurai
    { routeId: 'route_che_mad', busId: 'bus_kallada_08', dep: '21:30', arr: '05:10', price: 940 },
    { routeId: 'route_che_mad', busId: 'bus_srs_07', dep: '22:15', arr: '06:00', price: 640 },
  ];

  const busMap = new Map(buses.map((b) => [b._id, b]));
  const routeMap = new Map(routes.map((r) => [r._id, r]));

  const allSchedules: Doc[] = [];
  const allSeats: Doc[] = [];

  // Seed next 8 days (0..7) so searches work smoothly for upcoming dates
  for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
    const travelDate = formatYmd(dayOffset);
    for (let i = 0; i < routeScheduleConfigs.length; i++) {
      const cfg = routeScheduleConfigs[i];
      const bus = busMap.get(cfg.busId)!;
      const route = routeMap.get(cfg.routeId)!;
      const scheduleId = `sch_${cfg.routeId}_${cfg.busId}_d${dayOffset}_${i}`;

      const template = buildSeatTemplate(bus.layoutType, cfg.price);
      // Pre-mark a realistic few seats as already booked (never L1A or A1 so concurrency tests can easily pick A1/L1A!)
      const preBookedSet = new Set(['L3B', 'L4C', 'U3B', 'C3', 'D4', 'E2']);
      let availableCount = 0;
      for (const s of template) {
        const isBooked = preBookedSet.has(s.seatNumber);
        if (!isBooked) availableCount++;
        allSeats.push({
          _id: `seat_${scheduleId}_${s.seatNumber}`,
          scheduleId,
          seatNumber: s.seatNumber,
          deck: s.deck,
          row: s.row,
          col: s.col,
          type: s.type,
          price: s.price,
          isLadies: s.isLadies,
          status: isBooked ? 'booked' : 'available',
          reservedBy: null,
          reservationGroupId: null,
          reservedUntil: null,
          bookingId: isBooked ? 'seed_booked' : null,
        });
      }

      allSchedules.push({
        _id: scheduleId,
        busId: bus._id,
        routeId: route._id,
        from: route.from,
        to: route.to,
        travelDate,
        departureTime: cfg.dep,
        arrivalTime: cfg.arr,
        durationMinutes: route.durationMinutes,
        basePrice: cfg.price,
        boardingPoints: route.boardingPoints,
        droppingPoints: route.droppingPoints,
        totalSeats: template.length,
        availableSeats: availableCount,
        isActive: true,
        createdAt: new Date(),
      });
    }
  }

  await db.schedules.insertMany(allSchedules);
  await db.seats.insertMany(allSeats);

  // Coupons (server-validated discounts)
  const nextYear = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
  const coupons: Doc[] = [
    { _id: 'cpn_festive20', code: 'FESTIVE20', title: 'Festival Travel Special', discountType: 'percent', discountValue: 20, minAmount: 400, maxDiscount: 300, validFrom: new Date('2025-01-01'), validUntil: nextYear, maxUsesPerUser: 2, isActive: true, usedBy: {} },
    { _id: 'cpn_diwali25', code: 'DIWALI25', title: 'Diwali Dhamaka', discountType: 'percent', discountValue: 25, minAmount: 800, maxDiscount: 400, validFrom: new Date('2025-01-01'), validUntil: nextYear, maxUsesPerUser: 1, isActive: true, usedBy: {} },
    { _id: 'cpn_sankranti15', code: 'SANKRANTI15', title: 'Sankranti Homecoming', discountType: 'percent', discountValue: 15, minAmount: 500, maxDiscount: 250, validFrom: new Date('2025-01-01'), validUntil: nextYear, maxUsesPerUser: 2, isActive: true, usedBy: {} },
    { _id: 'cpn_dussehra20', code: 'DUSSEHRA20', title: 'Dussehra Express Offer', discountType: 'percent', discountValue: 20, minAmount: 600, maxDiscount: 300, validFrom: new Date('2025-01-01'), validUntil: nextYear, maxUsesPerUser: 2, isActive: true, usedBy: {} },
    { _id: 'cpn_xmas15', code: 'XMAS15', title: 'Christmas Holiday Ride', discountType: 'fixed', discountValue: 150, minAmount: 700, maxDiscount: 150, validFrom: new Date('2025-01-01'), validUntil: nextYear, maxUsesPerUser: 1, isActive: true, usedBy: {} },
    { _id: 'cpn_newyear20', code: 'NEWYEAR20', title: 'New Year Getaway', discountType: 'percent', discountValue: 20, minAmount: 750, maxDiscount: 350, validFrom: new Date('2025-01-01'), validUntil: nextYear, maxUsesPerUser: 1, isActive: true, usedBy: {} },
    { _id: 'cpn_summer10', code: 'SUMMER10', title: 'Summer Vacation Escape', discountType: 'percent', discountValue: 10, minAmount: 300, maxDiscount: 200, validFrom: new Date('2025-01-01'), validUntil: nextYear, maxUsesPerUser: 3, isActive: true, usedBy: {} },
    { _id: 'cpn_weekend12', code: 'WEEKEND12', title: 'Special Weekend Deal', discountType: 'percent', discountValue: 12, minAmount: 450, maxDiscount: 180, validFrom: new Date('2025-01-01'), validUntil: nextYear, maxUsesPerUser: 4, isActive: true, usedBy: {} },
    { _id: 'cpn_firstgo25', code: 'FIRSTGO25', title: 'First Booking Bonus', discountType: 'fixed', discountValue: 200, minAmount: 450, maxDiscount: 200, validFrom: new Date('2025-01-01'), validUntil: nextYear, maxUsesPerUser: 1, isActive: true, usedBy: {} },
    { _id: 'cpn_student15', code: 'STUDENT15', title: 'Student Saver Pass', discountType: 'percent', discountValue: 15, minAmount: 300, maxDiscount: 200, validFrom: new Date('2025-01-01'), validUntil: nextYear, maxUsesPerUser: 5, isActive: true, usedBy: {} },
  ];
  await db.coupons.insertMany(coupons);

  const offers: Doc[] = [
    { _id: 'off_diwali', name: 'Diwali Festival Offer', category: 'Diwali', description: 'Save 25% up to ₹400 on intercity sleeper & AC buses across South India.', couponCode: 'DIWALI25', discountLabel: '25% OFF', minAmount: 800, maxDiscount: 400, validUntil: nextYear, accent: '#D97706', imageUrl: BUS_IMAGES.vrl, terms: 'Valid once per user on bookings of ₹800 or above.', isActive: true },
    { _id: 'off_sankranti', name: 'Sankranti Homecoming', category: 'Sankranti', description: 'Flat 15% savings for trips to Nellore, Tirupati, Vijayawada and Hyderabad.', couponCode: 'SANKRANTI15', discountLabel: '15% OFF', minAmount: 500, maxDiscount: 250, validUntil: nextYear, accent: '#0F766E', imageUrl: BUS_IMAGES.orange, terms: 'Applicable up to 2 times per registered account.', isActive: true },
    { _id: 'off_dussehra', name: 'Dussehra Travel Pass', category: 'Dussehra', description: 'Celebrate with 20% off AC Seater and Sleeper tickets on all routes.', couponCode: 'DUSSEHRA20', discountLabel: '20% OFF', minAmount: 600, maxDiscount: 300, validUntil: nextYear, accent: '#B45309', imageUrl: BUS_IMAGES.kaveri, terms: 'Valid for all online and demo checkout bookings.', isActive: true },
    { _id: 'off_xmas', name: 'Christmas Holiday Offer', category: 'Christmas', description: 'Instant ₹150 discount on bookings above ₹700 during holiday travel.', couponCode: 'XMAS15', discountLabel: '₹150 OFF', minAmount: 700, maxDiscount: 150, validUntil: nextYear, accent: '#DC2626', imageUrl: BUS_IMAGES.morningstar, terms: 'One redemption per customer.', isActive: true },
    { _id: 'off_newyear', name: 'New Year Escape', category: 'New Year', description: 'Kick off your trips with 20% off overnight luxury coaches.', couponCode: 'NEWYEAR20', discountLabel: '20% OFF', minAmount: 750, maxDiscount: 350, validUntil: nextYear, accent: '#1D4ED8', imageUrl: BUS_IMAGES.interior, terms: 'Applicable on sleeper and lounge buses.', isActive: true },
    { _id: 'off_summer', name: 'Summer Vacation Offer', category: 'Summer', description: 'Cool AC rides with 10% off family and solo bookings.', couponCode: 'SUMMER10', discountLabel: '10% OFF', minAmount: 300, maxDiscount: 200, validUntil: nextYear, accent: '#0284C7', imageUrl: BUS_IMAGES.kaveri, terms: 'Valid up to 3 times per user.', isActive: true },
    { _id: 'off_weekend', name: 'Special Weekend Deal', category: 'Weekend', description: 'Plan quick Friday–Sunday returns with 12% off every ticket.', couponCode: 'WEEKEND12', discountLabel: '12% OFF', minAmount: 450, maxDiscount: 180, validUntil: nextYear, accent: '#059669', imageUrl: BUS_IMAGES.orange, terms: 'Minimum cart value ₹450.', isActive: true },
    { _id: 'off_first', name: 'First Booking Bonus', category: 'First Booking', description: 'New to BusGo? Take ₹200 off your very first intercity bus seat.', couponCode: 'FIRSTGO25', discountLabel: '₹200 OFF', minAmount: 450, maxDiscount: 200, validUntil: nextYear, accent: '#0F766E', imageUrl: BUS_IMAGES.hero, terms: 'Single use per new BusGo account.', isActive: true },
    { _id: 'off_student', name: 'Student Travel Discount', category: 'Student', description: 'Consistent 15% savings for college commutes and weekend trips home.', couponCode: 'STUDENT15', discountLabel: '15% OFF', minAmount: 300, maxDiscount: 200, validUntil: nextYear, accent: '#334155', imageUrl: BUS_IMAGES.morningstar, terms: 'Valid up to 5 redemptions.', isActive: true },
    { _id: 'off_festive', name: 'All-Season Festive Deal', category: 'Festival', description: 'Apply FESTIVE20 during checkout for 20% off eligible journeys.', couponCode: 'FESTIVE20', discountLabel: '20% OFF', minAmount: 400, maxDiscount: 300, validUntil: nextYear, accent: '#0F766E', imageUrl: BUS_IMAGES.vrl, terms: 'Cannot be combined with other coupons.', isActive: true },
  ];
  await db.offers.insertMany(offers);

  const reviews: Doc[] = [
    { _id: 'rev_1', busId: 'bus_orange_01', userName: 'Ananya Reddy', rating: 5, comment: 'Spotless Volvo berths and departed Nellore strictly on time. Smooth drive to Tirupati.', route: 'Nellore → Tirupati', createdAt: new Date(Date.now() - 4 * 86400000) },
    { _id: 'rev_2', busId: 'bus_kaveri_02', userName: 'Karthik Rao', rating: 5, comment: 'Very comfortable legroom and responsive staff. Live tracking matched our arrival to the minute.', route: 'Nellore → Tirupati', createdAt: new Date(Date.now() - 7 * 86400000) },
    { _id: 'rev_3', busId: 'bus_intrcity_05', userName: 'Divya Nair', rating: 5, comment: 'Clean washroom on board and great boarding lounge experience before our overnight Hyderabad ride.', route: 'Hyderabad → Bengaluru', createdAt: new Date(Date.now() - 10 * 86400000) },
    { _id: 'rev_4', busId: 'bus_vrl_04', userName: 'Pradeep Kumar', rating: 4, comment: 'Quiet cabin overnight, good blankets and reliable charging sockets at every berth.', route: 'Hyderabad → Bengaluru', createdAt: new Date(Date.now() - 12 * 86400000) },
    { _id: 'rev_5', busId: 'bus_morningstar_03', userName: 'Sneha Menon', rating: 5, comment: 'Loved the hybrid layout. Upper berths feel private and the AC cooling stayed balanced.', route: 'Chennai → Vijayawada', createdAt: new Date(Date.now() - 15 * 86400000) },
  ];
  await db.reviews.insertMany(reviews);

  console.log(`[BusGo Seed] Seeded ${buses.length} buses, ${routes.length} routes, ${allSchedules.length} schedules, ${offers.length} offers.`);
}
