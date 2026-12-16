-- Wikipedia sitelinks of a Wikidata-imported answer; its prior comes from them (§8.4).
ALTER TABLE "CanonicalAnswer" ADD COLUMN "sitelinks" INTEGER;
