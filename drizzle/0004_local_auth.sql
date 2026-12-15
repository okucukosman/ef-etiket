CREATE TABLE `ef_auth_limits` (
	`bucket` text PRIMARY KEY NOT NULL,
	`expires` integer NOT NULL,
	`hits` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ef_limit_expiry` ON `ef_auth_limits` (`expires`);--> statement-breakpoint
CREATE TABLE `ef_sessions` (
	`digest` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`version` integer NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `ef_users`(`owner`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ef_session_expiry` ON `ef_sessions` (`expires`);--> statement-breakpoint
CREATE INDEX `ef_session_owner` ON `ef_sessions` (`owner`);--> statement-breakpoint
CREATE TABLE `ef_users` (
	`owner` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`password_hash` text,
	`recovery_hash` text NOT NULL,
	`claim_expiry` integer,
	`version` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `ef_members`(`owner`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ef_username` ON `ef_users` (`username`);