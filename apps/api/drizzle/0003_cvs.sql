CREATE TABLE "cvs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "cvs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"session_hash" text,
	"text" text NOT NULL,
	"skills" text[] NOT NULL,
	"embedding" vector(1024),
	"is_sample" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone,
	CONSTRAINT "cvs_session_hash" UNIQUE("session_hash"),
	CONSTRAINT "cvs_owner_and_expiry" CHECK ("cvs"."is_sample" or ("cvs"."session_hash" is not null and "cvs"."expires_at" is not null))
);
