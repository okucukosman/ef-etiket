CREATE TABLE `ef_pairs` (
	`code` text PRIMARY KEY NOT NULL,
	`sku` text NOT NULL,
	`seq` integer,
	`variant` text,
	`product` text,
	`state` text NOT NULL,
	`updated` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pairs_sku` ON `ef_pairs` (`sku`);--> statement-breakpoint
CREATE UNIQUE INDEX `pairs_seq` ON `ef_pairs` (`seq`);--> statement-breakpoint
CREATE UNIQUE INDEX `pairs_variant` ON `ef_pairs` (`variant`);