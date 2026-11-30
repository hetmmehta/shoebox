/**
 * Receipts abbreviate everything ("GV WHL MLK GAL"). Expands common short forms so a search for
 * "milk" finds "MLK", and the product-photo lookup has something sensible to search for.
 * (Claude does this far better; this is for the offline OCR path.)
 */
const WORDS: Record<string, string> = {
  // Store brands
  GV: "Great Value", KS: "Kirkland Signature", KIRK: "Kirkland", MM: "Member's Mark",
  TJ: "Trader Joe's", TJS: "Trader Joe's", SIG: "Signature", UPUP: "Up&Up", GG: "Good & Gather",
  EQ: "Equate", MS: "Marketside",
  // Groceries
  MLK: "Milk", WHL: "Whole", WHT: "White", BRD: "Bread", CHS: "Cheese", CHSE: "Cheese",
  CHKN: "Chicken", CKN: "Chicken", BNLS: "Boneless", SKNLS: "Skinless", BRST: "Breast",
  GRND: "Ground", BF: "Beef", TRKY: "Turkey", PRK: "Pork", SAUS: "Sausage",
  LG: "Large", XL: "Extra Large", SM: "Small", MED: "Medium",
  ORG: "Organic", ORGN: "Organic", NAT: "Natural", FF: "Fat Free", LF: "Low Fat", RF: "Reduced Fat",
  YOG: "Yogurt", YGRT: "Yogurt", BTR: "Butter", BUTR: "Butter", CRM: "Cream", SR: "Sour",
  BNNA: "Banana", BAN: "Banana", APPL: "Apple", STRWB: "Strawberries", STRAWB: "Strawberries",
  BLUEB: "Blueberries", AVOC: "Avocado", AVO: "Avocado", TOM: "Tomato", TOMS: "Tomatoes",
  POT: "Potato", POTS: "Potatoes", ONN: "Onion", LETT: "Lettuce", BROC: "Broccoli",
  VEG: "Vegetable", VEGG: "Veggie", FRT: "Fruit", OJ: "Orange Juice", JCE: "Juice", JC: "Juice",
  WTR: "Water", SPRK: "Sparkling", SDA: "Soda", DT: "Diet", COF: "Coffee", COFF: "Coffee",
  CRL: "Cereal", CRKR: "Crackers", CHPS: "Chips", PB: "Peanut Butter", CHOC: "Chocolate",
  VAN: "Vanilla", STRW: "Strawberry", FRZ: "Frozen", FRZN: "Frozen", PZZA: "Pizza", PIZ: "Pizza",
  PST: "Pasta", SCE: "Sauce", SAU: "Sauce", FLR: "Flour", SGR: "Sugar", SLT: "Salt",
  // Household
  TP: "Toilet Paper", BTH: "Bath", TIS: "Tissue", TWL: "Towels", PPR: "Paper",
  DET: "Detergent", DTRG: "Detergent", LNDRY: "Laundry", DSH: "Dish", SP: "Soap",
  SHMP: "Shampoo", COND: "Conditioner", TTHPST: "Toothpaste", BTRY: "Battery", BATT: "Batteries",
  BG: "Bag", BGS: "Bags", TRSH: "Trash",
  // Sizes and packs
  GAL: "Gallon", HG: "Half Gallon", QT: "Quart", PT: "Pint", DZ: "Dozen", DOZ: "Dozen",
  PK: "Pack", CT: "Count", OZ: "oz", LB: "lb", LBS: "lb", EA: "each",
};

export function titleCase(word: string): string {
  if (!/\p{L}/u.test(word) || word !== word.toUpperCase()) return word;
  if (/^\d/.test(word)) return word.toLowerCase();
  return word[0] + word.slice(1).toLowerCase();
}

export function expandItemName(name: string): string {
  return name
    .split(/[\s/]+/)
    .filter(Boolean)
    .map((token) => WORDS[token.toUpperCase().replace(/[^\p{L}\p{N}]/gu, "")] ?? titleCase(token))
    .join(" ");
}
