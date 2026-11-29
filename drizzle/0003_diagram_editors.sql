CREATE TABLE `diagram_editor` (
	`diagram_id` text NOT NULL,
	`user_id` text NOT NULL,
	`added_at` text NOT NULL,
	PRIMARY KEY(`diagram_id`, `user_id`),
	FOREIGN KEY (`diagram_id`) REFERENCES `diagram`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `diagram_editor_user_idx` ON `diagram_editor` (`user_id`);