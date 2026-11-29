export type Product = {
  slug: string;
  name: string;
  category: string;
  price: number;
  image: string;
  short: string;
  description: string;
  details: string[];
  addedOrder: number; // higher = newer
};

export const products: Product[] = [
  {
    slug: "nuage-quilted-shoulder-bag", name: "Nuage Quilted Shoulder Bag", category: "bags", price: 3900, image: "bag-quilted.jpg", addedOrder: 12,
    short: "A puffy blush bag with a slim chain strap.",
    description: "Soft as a cloud and just big enough for your phone, keys, lip balm and a pocket mirror. The quilted blush finish and slim chain strap dress up a simple outfit without trying too hard.",
    details: ["Quilted puffer finish", "Slim chain shoulder strap", "Magnetic snap closure"],
  },
  {
    slug: "souk-striped-tote", name: "Souk Striped Tote", category: "bags", price: 2600, image: "bag-tote.jpg", addedOrder: 7,
    short: "Cream and pink canvas tote with a little bow.",
    description: "An everyday canvas tote in cream and rose stripes, finished with a small bow. Roomy enough for books, groceries or a day at the beach.",
    details: ["Sturdy canvas", "Shoulder-length handles", "Bow detail"],
  },
  {
    slug: "perle-bow-mini-pouch", name: "Perle Bow Mini Pouch", category: "bags", price: 2900, image: "bag-pouch.jpg", addedOrder: 10,
    short: "Satin mini pouch with a pearl handle.",
    description: "A tiny satin pouch with a pearl-beaded handle, made for weddings, dinners and evenings when you only need the essentials.",
    details: ["Satin finish", "Pearl-beaded handle", "Fits phone and lipstick"],
  },
  {
    slug: "jardin-pressed-flower-case", name: "Jardin Pressed-Flower Case", category: "phone", price: 1800, image: "phone-case.jpg", addedOrder: 11,
    short: "Clear case with real-look pressed petals.",
    description: "A glossy clear phone case with delicate pink pressed-flower details. Tell us your phone model on WhatsApp and we will confirm availability.",
    details: ["Clear glossy shell", "Floral inlay", "Model confirmed on WhatsApp"],
  },
  {
    slug: "coeur-beaded-phone-strap", name: "Cœur Beaded Phone Strap", category: "phone", price: 1200, image: "phone-strap.jpg", addedOrder: 9,
    short: "Pink and pearl beads with a tiny heart.",
    description: "A hand-strung phone strap in pink and pearl beads with a small heart pendant. Clip it to your case and carry it like a bracelet.",
    details: ["Beaded strap", "Heart pendant", "Universal loop attachment"],
  },
  {
    slug: "amour-heart-phone-grip", name: "Amour Heart Phone Grip", category: "phone", price: 900, image: "phone-grip.jpg", addedOrder: 5,
    short: "A heart-shaped grip and stand.",
    description: "A sweet heart-shaped grip that sticks to the back of your phone, so you can hold it comfortably or stand it up for videos.",
    details: ["Adhesive back", "Doubles as a stand", "Glossy pink finish"],
  },
  {
    slug: "rosette-enamel-pocket-mirror", name: "Rosette Enamel Pocket Mirror", category: "mirrors", price: 1500, image: "mirror-rose.jpg", addedOrder: 8,
    short: "Round compact with an embossed rose lid.",
    description: "A round compact mirror with a pink enamel lid and an embossed rose. Small enough for any pocket, pretty enough to leave on your vanity.",
    details: ["Enamel lid", "Embossed rose", "Double-sided mirror"],
  },
  {
    slug: "petit-coeur-mirror", name: "Petit Cœur Mirror", category: "mirrors", price: 1300, image: "mirror-heart.jpg", addedOrder: 6,
    short: "Heart-shaped mirror with a golden rim.",
    description: "A little heart-shaped mirror with a gold-tone rim. A lovely small gift for a sister, a friend or yourself.",
    details: ["Heart shape", "Gold-tone rim", "Pocket size"],
  },
  {
    slug: "ruban-hardcover-notebook", name: "Ruban Hardcover Notebook", category: "stationery", price: 1100, image: "notebook.jpg", addedOrder: 4,
    short: "Pastel notebook with an embossed bow.",
    description: "A pastel pink hardcover notebook with an embossed bow and a ribbon bookmark, for to-do lists, journaling or class notes.",
    details: ["Hardcover", "Ribbon bookmark", "Lined pages"],
  },
  {
    slug: "perle-gel-pen-set", name: "Perle Gel Pen Set", category: "stationery", price: 800, image: "pens.jpg", addedOrder: 3,
    short: "Four pastel gel pens with pearl caps.",
    description: "A set of four smooth gel pens in soft pastel bodies with pearl-topped caps. They make writing a grocery list feel special.",
    details: ["Set of four", "Smooth gel ink", "Pearl caps"],
  },
  {
    slug: "pompon-initial-bag-charm", name: "Pompon Initial Bag Charm", category: "charms", price: 1400, image: "charm-pompom.jpg", addedOrder: 2,
    short: "Pompom, pearls and a little gold letter.",
    description: "A fluffy pink pompom bag charm with pearls and a small gold letter. Send us your preferred initial on WhatsApp after ordering.",
    details: ["Fluffy pompom", "Pearl accents", "Initial confirmed on WhatsApp"],
  },
  {
    slug: "cerise-keychain-charm", name: "Cerise Keychain Charm", category: "charms", price: 700, image: "charm-cherry.jpg", addedOrder: 1,
    short: "A pink enamel cherry with a tiny bow.",
    description: "A delicate keychain charm with a pink enamel cherry and a little bow on a gold-tone ring. The small detail your keys were missing.",
    details: ["Enamel cherry", "Bow accent", "Gold-tone ring"],
  },
];

export const getProduct = (slug: string) => products.find((p) => p.slug === slug);
