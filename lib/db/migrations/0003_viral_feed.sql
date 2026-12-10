CREATE TABLE `feed_items` (
	`day` text NOT NULL,
	`recipe_id` text NOT NULL,
	`rank` integer NOT NULL,
	`reason` text,
	PRIMARY KEY(`day`, `recipe_id`)
);
--> statement-breakpoint
CREATE TABLE `job_runs` (
	`job` text PRIMARY KEY NOT NULL,
	`ran_on` text NOT NULL,
	`ok` integer NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	`message` text
);
