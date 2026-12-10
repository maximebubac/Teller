ALTER TABLE `recipe_ingredients` ADD `qty_suggested` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `recipes` ADD `source_caption` text;