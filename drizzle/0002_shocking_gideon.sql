CREATE TABLE `issued_codes` (
	`code` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`note` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `issued_history` ON `issued_codes` (`owner`,`created`,`code`);