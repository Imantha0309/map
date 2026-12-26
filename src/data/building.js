// Sample building: "Meridian Mall" (fictional). 1 map unit = 0.1 m.
export const UNIT_M = 0.1;
export const LEVELS = [1, 2, 3];
export const WIDTH = 1000, HEIGHT = 640;

export const ROWS = { A: 175, B: 325, C: 475 };   // horizontal corridors (centre y)
export const COLS = { W: 155, M: 500, E: 845 };   // vertical halls (centre x)

export const CORRIDOR_RECTS = [
  { x: 130, y: 150, w: 740, h: 50 }, { x: 130, y: 300, w: 740, h: 50 }, { x: 130, y: 450, w: 740, h: 50 },
  { x: 130, y: 150, w: 50, h: 350 }, { x: 475, y: 150, w: 50, h: 350 }, { x: 820, y: 150, w: 50, h: 350 },
  { x: 40, y: 300, w: 90, h: 50 },
];

// [slot, x, y, w, h, door x, door y, corridor]
const SLOTS = [
  ['w1', 40, 40, 90, 260, 130, 240, 'W'], ['w2', 40, 350, 90, 250, 130, 420, 'W'],
  ['e1', 870, 40, 90, 285, 870, 240, 'E'], ['e2', 870, 325, 90, 275, 870, 400, 'E'],
  ['t1', 130, 40, 130, 110, 205, 150, 'A'], ['st', 260, 40, 80, 110, 300, 150, 'A'],
  ['t2', 340, 40, 120, 110, 400, 150, 'A'], ['lf', 460, 40, 80, 110, 500, 150, 'A'],
  ['t3', 540, 40, 160, 110, 620, 150, 'A'], ['wc', 700, 40, 170, 110, 760, 150, 'A'],
  ['n1', 180, 200, 150, 100, 255, 200, 'A'], ['n2', 330, 200, 145, 100, 400, 200, 'A'],
  ['n3', 525, 200, 145, 100, 600, 200, 'A'], ['n4', 670, 200, 150, 100, 745, 200, 'A'],
  ['s1', 180, 350, 150, 100, 255, 450, 'C'], ['s2', 330, 350, 145, 100, 400, 450, 'C'],
  ['s3', 525, 350, 145, 100, 600, 450, 'C'], ['s4', 670, 350, 150, 100, 745, 450, 'C'],
  ['b1', 130, 500, 190, 100, 225, 500, 'C'], ['b2', 320, 500, 180, 100, 410, 500, 'C'],
  ['b3', 500, 500, 190, 100, 595, 500, 'C'], ['b4', 690, 500, 180, 100, 780, 500, 'C'],
];

// slot: [name, category, hours, keywords]
const COMMON = {
  st: ['Stairs', 'stairs', '24 h', 'stairs staircase steps'],
  lf: ['Elevator', 'elevator', '24 h', 'elevator lift wheelchair'],
  wc: ['Restroom', 'restroom', '09:00–22:00', 'restroom toilet bathroom washroom wc accessible'],
};
const TENANTS = {
  1: {
    w1: ['Pharmacy', 'health', '08:00–22:00', 'medicine drugs chemist pharmacy'],
    w2: ['Information Desk', 'service', '09:00–21:00', 'help information lost found desk'],
    e1: ['Bookstore', 'shopping', '10:00–21:00', 'books stationery reading magazine'],
    e2: ['Saffron Table', 'restaurant', '11:00–23:00', 'restaurant food dinner lunch indian eat meal'],
    t1: ['Stride Footwear', 'shopping', '10:00–21:00', 'shoes sneakers footwear boots sandals'],
    t2: ['Mobile Hub', 'shopping', '10:00–21:00', 'phone charger electronics mobile'],
    t3: ['Fashion Lane', 'shopping', '10:00–21:00', 'clothes clothing fashion dress shirt jeans'],
    n1: ['Bean Corner', 'cafe', '08:00–21:00', 'coffee cafe tea pastry'],
    n2: ['Kids World', 'shopping', '10:00–20:00', 'toys children kids games'],
    n3: ['Optic Studio', 'shopping', '10:00–20:00', 'glasses optician eyewear sunglasses'],
    n4: ['Gift Nook', 'shopping', '10:00–20:00', 'gift souvenir card'],
    s1: ['Cash Point', 'service', '24 h', 'atm cash bank money'],
    s2: ['Florist', 'shopping', '09:00–20:00', 'flowers bouquet plant'],
    s3: ['Beauty Bar', 'shopping', '10:00–21:00', 'cosmetics makeup beauty perfume salon'],
    s4: ['Juice Stand', 'cafe', '09:00–21:00', 'juice smoothie drink'],
    b1: ['Supermarket', 'shopping', '08:00–22:00', 'grocery groceries supermarket food snacks'],
    b2: ['Sports House', 'shopping', '10:00–21:00', 'sports gym fitness running'],
    b3: ['Home Store', 'shopping', '10:00–21:00', 'home kitchen furniture decor'],
    b4: ['Parcel Lockers', 'service', '24 h', 'parcel delivery pickup locker'],
  },
  2: {
    w1: ['SoleLab Sneakers', 'shopping', '10:00–21:00', 'shoes sneakers footwear trainers'],
    w2: ['Prayer Room', 'service', '24 h', 'prayer quiet room'],
    e1: ['Noodle House', 'restaurant', '11:00–22:00', 'restaurant noodles ramen asian food eat'],
    e2: ['Food Court', 'restaurant', '10:00–22:00', 'food court restaurant eat fast lunch dinner'],
    t1: ['Denim Co', 'shopping', '10:00–21:00', 'jeans clothes clothing'],
    t2: ['Game Vault', 'shopping', '10:00–21:00', 'video games console'],
    t3: ['Tech Arena', 'shopping', '10:00–21:00', 'laptop computer electronics headphones'],
    n1: ['Crust Pizza', 'restaurant', '11:00–23:00', 'pizza restaurant italian food eat'],
    n2: ['Tea House', 'cafe', '09:00–21:00', 'tea cafe coffee'],
    n3: ['Watch Gallery', 'shopping', '10:00–20:00', 'watch watches jewellery'],
    n4: ['Bag Atelier', 'shopping', '10:00–20:00', 'bags luggage handbag backpack'],
    s1: ['Barber', 'service', '10:00–20:00', 'haircut barber salon'],
    s2: ['Art Supply', 'shopping', '10:00–20:00', 'art paint craft'],
    s3: ['Music Room', 'shopping', '10:00–20:00', 'music instrument guitar'],
    s4: ['Dessert Lab', 'cafe', '11:00–22:00', 'dessert ice cream sweet cake'],
    b1: ['Department Store', 'shopping', '10:00–22:00', 'department clothes home'],
    b2: ['Pet Corner', 'shopping', '10:00–20:00', 'pet dog cat'],
    b3: ['Travel Desk', 'service', '10:00–19:00', 'travel ticket tour'],
    b4: ['Phone Repair', 'service', '10:00–20:00', 'repair screen battery phone'],
  },
  3: {
    w1: ['Arcade', 'entertainment', '11:00–23:00', 'arcade games play'],
    w2: ['Gym', 'entertainment', '06:00–23:00', 'gym fitness workout'],
    e1: ['Cineplex', 'entertainment', '10:00–24:00', 'cinema movie movies film theatre theater'],
    e2: ['Rooftop Grill', 'restaurant', '12:00–23:00', 'grill restaurant steak dinner food eat'],
    t1: ['Bowling Alley', 'entertainment', '11:00–23:00', 'bowling'],
    t2: ['VR Zone', 'entertainment', '11:00–22:00', 'virtual reality vr'],
    t3: ['Event Hall', 'service', '09:00–22:00', 'event exhibition hall'],
    n1: ['Clinic', 'health', '09:00–18:00', 'clinic doctor first aid medical'],
    n2: ['Library Lounge', 'service', '09:00–20:00', 'library study wifi'],
    n3: ['Coworking', 'service', '08:00–22:00', 'work office coworking'],
    n4: ['Coffee Lab', 'cafe', '09:00–22:00', 'coffee cafe espresso'],
    s1: ['Management Office', 'service', '09:00–17:00', 'management office complaint'],
    s2: ['Nursery', 'service', '10:00–20:00', 'baby nursery feeding'],
    s3: ['Photo Studio', 'service', '10:00–19:00', 'photo passport picture'],
    s4: ['Candy Shop', 'shopping', '11:00–21:00', 'candy chocolate sweets'],
    b1: ['Trampoline Park', 'entertainment', '11:00–21:00', 'trampoline jump'],
    b2: ['Karaoke', 'entertainment', '12:00–24:00', 'karaoke singing'],
    b3: ['Escape Room', 'entertainment', '11:00–22:00', 'escape puzzle'],
    b4: ['Storage', 'service', '—', 'storage'],
  },
};

export function makeRooms() {
  return LEVELS.flatMap(level => SLOTS.map(([slot, x, y, w, h, dx, dy, corridor]) => {
    const [name, category, hours, keywords] = COMMON[slot] ?? TENANTS[level][slot];
    return { id: `L${level}-${slot}`, slot, level, x, y, w, h, door: { x: dx, y: dy }, corridor, name, category, hours, keywords, doorOpen: true };
  }));
}

export const CAMERAS = [
  { id: 'CAM-01', name: 'Main Corridor', level: 1, pos: [515, 309], covers: 'Corridor B · east', quad: [[545, 303], [545, 347], [805, 347], [805, 303]] },
  { id: 'CAM-02', name: 'Food Court', level: 2, pos: [858, 510], covers: 'East hall · south', quad: [[867, 470], [823, 470], [823, 330], [867, 330]] },
  { id: 'CAM-03', name: 'Shopping Area', level: 1, pos: [190, 490], covers: 'Corridor C · west', quad: [[215, 453], [215, 497], [455, 497], [455, 453]] },
  { id: 'CAM-04', name: 'Elevator Lobby', level: 1, pos: [340, 190], covers: 'Corridor A · west', quad: [[365, 153], [365, 197], [530, 197], [530, 153]] },
];
export const BOX_POS = { x: 672, y: 325 };
export const ENTRANCE = { x: 62, y: 325 };
