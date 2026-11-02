-- ATC classification may hold several codes/descriptions: widen to 200 chars.
ALTER TABLE "products" ALTER COLUMN "atc_classification" TYPE VARCHAR(200);
