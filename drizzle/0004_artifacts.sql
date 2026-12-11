ALTER TABLE `diagram` RENAME TO `artifact`;
--> statement-breakpoint
ALTER TABLE `artifact` ADD `kind` text DEFAULT 'diagram' NOT NULL;
--> statement-breakpoint
DROP INDEX `diagram_owner_key_idx`;
--> statement-breakpoint
CREATE UNIQUE INDEX `artifact_owner_kind_key_idx` ON `artifact` (`owner_id`,`kind`,`key`);
--> statement-breakpoint
ALTER TABLE `diagram_editor` RENAME TO `artifact_editor`;
--> statement-breakpoint
ALTER TABLE `artifact_editor` RENAME COLUMN `diagram_id` TO `artifact_id`;
--> statement-breakpoint
DROP INDEX `diagram_editor_user_idx`;
--> statement-breakpoint
CREATE INDEX `artifact_editor_user_idx` ON `artifact_editor` (`user_id`);
--> statement-breakpoint
ALTER TABLE `revision` RENAME TO `diagram_revision`;
--> statement-breakpoint
ALTER TABLE `diagram_revision` RENAME COLUMN `diagram_id` TO `artifact_id`;
--> statement-breakpoint
CREATE TABLE `markdown_revision` (
	`artifact_id` text NOT NULL,
	`n` integer NOT NULL,
	`at` text NOT NULL,
	`message` text NOT NULL,
	`body` text NOT NULL,
	PRIMARY KEY(`artifact_id`, `n`),
	FOREIGN KEY (`artifact_id`) REFERENCES `artifact`(`id`) ON UPDATE no action ON DELETE cascade
);
