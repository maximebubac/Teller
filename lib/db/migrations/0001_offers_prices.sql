CREATE TABLE `match_overrides` (
	`key` text PRIMARY KEY NOT NULL,
	`product_id` text,
	`decided_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `offer_fetches` (
	`plz` text NOT NULL,
	`provider` text NOT NULL,
	`fetched_on` text NOT NULL,
	`ok` integer NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	`rejected` integer DEFAULT 0 NOT NULL,
	`message` text,
	PRIMARY KEY(`plz`, `provider`)
);
--> statement-breakpoint
CREATE TABLE `offers` (
	`id` text NOT NULL,
	`plz` text NOT NULL,
	`provider` text NOT NULL,
	`store` text NOT NULL,
	`name` text NOT NULL,
	`brand` text,
	`price_cents` integer NOT NULL,
	`old_price_cents` integer,
	`quantity` real NOT NULL,
	`unit` text NOT NULL,
	`unit_price_cents` integer,
	`valid_from` text NOT NULL,
	`valid_to` text NOT NULL,
	`category` text NOT NULL,
	`image_url` text,
	`source` text NOT NULL,
	`source_url` text,
	`product_id` text,
	`confidence` real DEFAULT 0 NOT NULL,
	`match_status` text NOT NULL,
	PRIMARY KEY(`id`, `plz`)
);
--> statement-breakpoint
CREATE INDEX `offers_plz_valid_idx` ON `offers` (`plz`,`valid_to`);--> statement-breakpoint
CREATE TABLE `prices` (
	`product_id` text NOT NULL,
	`store` text NOT NULL,
	`source` text NOT NULL,
	`cents` integer NOT NULL,
	`label` text NOT NULL,
	`observed_at` text NOT NULL,
	`estimated` integer DEFAULT false NOT NULL,
	PRIMARY KEY(`product_id`, `store`, `source`)
);
