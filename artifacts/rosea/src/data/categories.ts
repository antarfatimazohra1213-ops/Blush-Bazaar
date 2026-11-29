export type Category = {
  slug: string;
  name: string;
  blurb: string;
  cover: string;
};

export const categories: Category[] = [
  { slug: "bags", name: "Bags", blurb: "Soft little bags for errands, cafés and everything between.", cover: "bag-quilted.jpg" },
  { slug: "phone", name: "Phone Accessories", blurb: "Cases, straps and grips that make your phone feel like yours.", cover: "phone-case.jpg" },
  { slug: "mirrors", name: "Pocket Mirrors", blurb: "A quick glance, a pretty compact, always in your bag.", cover: "mirror-rose.jpg" },
  { slug: "stationery", name: "Stationery", blurb: "Notebooks and pens for lists, letters and daydreams.", cover: "notebook.jpg" },
  { slug: "charms", name: "Charms", blurb: "Tiny keychains and bag charms with a lot of personality.", cover: "charm-pompom.jpg" },
];

export const getCategory = (slug: string) => categories.find((c) => c.slug === slug);
