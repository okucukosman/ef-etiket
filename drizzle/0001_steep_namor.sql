CREATE TABLE `ef_members` (
	`owner` text PRIMARY KEY NOT NULL,
	`scope` text,
	`attempts` integer NOT NULL,
	`window_start` integer NOT NULL
);
