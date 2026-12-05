// Supermarket sections by product name (display only).  Kept dependency-free so the parser can use it.

// Keywords per section (Hebrew / English / Russian).  Matching is "contains", case-insensitive.
const SECTIONS = [
  ["produce", ["עגבני", "מלפפון", "בצל", "תפוח", "בננ", "לימון", "גזר", "חסה", "פטרוז", "שום", "תפוז", "ירק", "פרי", "אבוקדו", "תפוח אדמה", "tomato", "cucumber", "onion", "apple", "banana", "lemon", "carrot", "lettuce", "potato", "fruit", "vegetable", "помидор", "огурц", "лук", "яблок", "банан", "лимон", "морков", "картоф", "овощ", "фрукт"]],
  ["dairy", ["חלב", "גבינ", "יוגורט", "שמנת", "קוטג", "חמאה", "ביצים", "ביצה", "milk", "cheese", "yogurt", "yoghurt", "cream", "butter", "egg", "молок", "сыр", "йогурт", "сметан", "масло", "яйц"]],
  ["meat", ["עוף", "בשר", "שניצל", "דג", "סלמון", "נקניק", "chicken", "beef", "meat", "fish", "salmon", "sausage", "курин", "мясо", "рыб", "колбас"]],
  ["bakery", ["לחם", "פיתה", "לחמני", "חלה", "עוגה", "bread", "pita", "bun", "challah", "cake", "хлеб", "булк", "пирог"]],
  ["pantry", ["אורז", "פסטה", "קמח", "סוכר", "שמן", "מלח", "שימורים", "קפה", "תה", "רוטב", "קורנפלקס", "דגנים", "rice", "pasta", "flour", "sugar", "oil", "salt", "coffee", "tea", "cereal", "рис", "макарон", "мука", "сахар", "масло", "соль", "кофе", "чай"]],
  ["drinks", ["מים", "מיץ", "קולה", "בירה", "יין", "סודה", "water", "juice", "cola", "beer", "wine", "soda", "вода", "сок", "пиво", "вино"]],
  ["frozen", ["קפוא", "גלידה", "frozen", "ice cream", "заморож", "мороженое"]],
  ["cleaning", ["סבון", "נייר טואלט", "מגבות", "אבקת כביסה", "מרכך", "שקיות", "ניקוי", "אקונומיקה", "soap", "toilet paper", "detergent", "bleach", "trash bag", "мыло", "туалетн", "порошок", "чистящ", "пакет"]],
  ["care", ["שמפו", "משחת שיניים", "דאודורנט", "טמפון", "חיתול", "shampoo", "toothpaste", "deodorant", "diaper", "шампунь", "зубная", "дезодорант", "подгузник"]],
];
export const sectionOf = (name) => {
  const n = String(name).toLowerCase();
  for (const [sec, words] of SECTIONS) if (words.some((w) => n.includes(w))) return sec;
  return "other";
};
export const ORDER = [...SECTIONS.map(([s]) => s), "other"];

