ALTER TABLE "disputes" ADD COLUMN "reason_code" text;--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "admin_note" text;--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "resolved_by" text;--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "refund_minor" integer;--> statement-breakpoint
ALTER TABLE "disputes" ADD COLUMN "transfer_minor" integer;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;