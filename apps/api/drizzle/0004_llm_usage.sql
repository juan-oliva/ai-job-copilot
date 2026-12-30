CREATE TABLE "llm_usage" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "llm_usage_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"created_at" timestamp with time zone NOT NULL,
	"purpose" text NOT NULL,
	"model" text NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"reserved_cost" bigint NOT NULL,
	"actual_cost" bigint,
	"status" text DEFAULT 'reserved' NOT NULL,
	CONSTRAINT "llm_usage_status" CHECK ("llm_usage"."status" in ('reserved', 'answered', 'rejected', 'unknown'))
);
