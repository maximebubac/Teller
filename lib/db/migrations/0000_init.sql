CREATE TABLE `recipe_ingredients` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`recipe_id` text NOT NULL,
	`position` integer NOT NULL,
	`raw` text,
	`amount` real,
	`amount_max` real,
	`unit` text DEFAULT '' NOT NULL,
	`name` text NOT NULL,
	`note` text,
	`product_id` text,
	`base_qty` real DEFAULT 0 NOT NULL,
	`pantry` integer DEFAULT false NOT NULL,
	`match_confidence` real,
	`qty_estimated` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `recipe_ingredients_recipe_idx` ON `recipe_ingredients` (`recipe_id`);--> statement-breakpoint
CREATE TABLE `recipe_steps` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`recipe_id` text NOT NULL,
	`position` integer NOT NULL,
	`text` text NOT NULL,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `recipe_steps_recipe_idx` ON `recipe_steps` (`recipe_id`);--> statement-breakpoint
CREATE TABLE `recipes` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`short_title` text NOT NULL,
	`minutes` integer DEFAULT 0 NOT NULL,
	`servings` real NOT NULL,
	`diet` text NOT NULL,
	`kind` text NOT NULL,
	`status` text DEFAULT 'vollstaendig' NOT NULL,
	`source_kind` text NOT NULL,
	`source_name` text NOT NULL,
	`source_url` text NOT NULL,
	`creator` text,
	`views` integer,
	`badge` text,
	`image_url` text,
	`tint` text,
	`viral` integer DEFAULT false NOT NULL,
	`imported` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `recipes_source_url_idx` ON `recipes` (`source_url`);