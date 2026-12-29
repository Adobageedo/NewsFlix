import { z } from "zod";
export const pressSourceSchema = z
  .object({
    name: z.string().trim().min(1).max(150),
    url: z.string().url().startsWith("https://"),
  })
  .strict();
export type PressSource = z.infer<typeof pressSourceSchema>;
/** French news feeds recovered from the NewsFlix archives, plus LCP which links to official votes. */
export const pressSources: PressSource[] = [
  { name: "LCP", url: "https://lcp.fr/rss-actualites.xml" },
  { name: "La Dépêche", url: "https://www.ladepeche.fr/rss.xml" },
  { name: "Ouest-France", url: "https://www.ouest-france.fr/rss/une" },
  { name: "Sud Ouest", url: "https://www.sudouest.fr/rss.xml" },
  { name: "L’Humanité", url: "https://www.humanite.fr/feed" },
  {
    name: "Le Figaro",
    url: "https://www.lefigaro.fr/rss/figaro_actualites.xml",
  },
  { name: "La Croix", url: "https://www.la-croix.com/feeds/rss/site.xml" },
  {
    name: "Les Echos",
    url: "https://services.lesechos.fr/rss/les-echos-economie.xml",
  },
  { name: "Le JDD", url: "https://www.lejdd.fr/rss.xml" },
  {
    name: "Libération",
    url: "https://www.liberation.fr/arc/outboundfeeds/rss-all/category/politique/?outputType=xml",
  },
  {
    name: "Courrier international",
    url: "https://www.courrierinternational.com/feed/all/rss.xml",
  },
  { name: "Le Progrès", url: "https://www.leprogres.fr/rss" },
  {
    name: "La Nouvelle République",
    url: "https://www.lanouvellerepublique.fr/api/v1/rss/592bf255489a4555008b4568",
  },
  {
    name: "La Voix du Nord",
    url: "https://www.lavoixdunord.fr/rss2/610477/cible_principale",
  },
  { name: "Le Dauphiné libéré", url: "https://www.ledauphine.com/rss" },
  { name: "Franceinfo", url: "https://www.franceinfo.fr/france.rss" },
  { name: "Franceinfo", url: "https://www.franceinfo.fr/economie.rss" },
];
