-- CreateTable
CREATE TABLE "data_sources" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "source_type" VARCHAR(30) NOT NULL,
    "reference_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "data_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ingestion_runs" (
    "id" UUID NOT NULL,
    "source_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ,
    "status" VARCHAR(20) NOT NULL,
    "parser_version" VARCHAR(40) NOT NULL,
    "records_seen" INTEGER NOT NULL DEFAULT 0,
    "records_created" INTEGER NOT NULL DEFAULT 0,
    "records_rejected" INTEGER NOT NULL DEFAULT 0,
    "error_summary" TEXT,

    CONSTRAINT "ingestion_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "raw_draw_payloads" (
    "id" UUID NOT NULL,
    "ingestion_run_id" UUID NOT NULL,
    "draw_date" DATE,
    "payload" JSONB NOT NULL,
    "payload_hash" VARCHAR(128) NOT NULL,
    "collected_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "raw_draw_payloads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "draws" (
    "id" UUID NOT NULL,
    "draw_date" DATE NOT NULL,
    "station_code" VARCHAR(30),
    "prize_schema_version" VARCHAR(30) NOT NULL DEFAULT 'MODERN_27_PRIZES',
    "special_codes" JSONB,
    "status" VARCHAR(20) NOT NULL DEFAULT 'draft',
    "revision_no" SMALLINT NOT NULL DEFAULT 1,
    "source_id" UUID NOT NULL,
    "raw_payload_id" UUID,
    "source_reference" TEXT,
    "verified_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "draws_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "draw_results" (
    "id" UUID NOT NULL,
    "draw_id" UUID NOT NULL,
    "prize_code" VARCHAR(30) NOT NULL,
    "sequence_no" SMALLINT NOT NULL,
    "result_value" VARCHAR(20) NOT NULL,
    "digit_length" SMALLINT NOT NULL,
    "last_2_digits" CHAR(2) NOT NULL,
    "last_3_digits" CHAR(3),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "draw_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "draw_calendar_exceptions" (
    "exception_date" DATE NOT NULL,
    "reason_code" VARCHAR(50) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "draw_calendar_exceptions_pkey" PRIMARY KEY ("exception_date")
);

-- CreateTable
CREATE TABLE "data_quality_issues" (
    "id" UUID NOT NULL,
    "ingestion_run_id" UUID NOT NULL,
    "draw_id" UUID,
    "issue_code" VARCHAR(50) NOT NULL,
    "severity" VARCHAR(20) NOT NULL,
    "details" JSONB NOT NULL,
    "resolved_at" TIMESTAMPTZ,

    CONSTRAINT "data_quality_issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analysis_runs" (
    "id" UUID NOT NULL,
    "analysis_type" VARCHAR(80) NOT NULL,
    "dataset_snapshot" JSONB NOT NULL,
    "parameters" JSONB NOT NULL,
    "algorithm_version" VARCHAR(40) NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "started_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ,

    CONSTRAINT "analysis_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analysis_results" (
    "id" UUID NOT NULL,
    "analysis_run_id" UUID NOT NULL,
    "result_payload" JSONB NOT NULL,
    "summary" TEXT NOT NULL,
    "limitations" JSONB NOT NULL,

    CONSTRAINT "analysis_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "status" VARCHAR(20) NOT NULL,
    "model_name" VARCHAR(80),
    "total_prompt_tokens" INTEGER NOT NULL DEFAULT 0,
    "total_completion_tokens" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "agent_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_messages" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "role" VARCHAR(20) NOT NULL,
    "content" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tool_executions" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "tool_name" VARCHAR(100) NOT NULL,
    "tool_version" VARCHAR(40) NOT NULL,
    "input_payload" JSONB NOT NULL,
    "output_payload" JSONB,
    "status" VARCHAR(20) NOT NULL,
    "duration_ms" INTEGER,
    "error" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tool_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" UUID NOT NULL,
    "analysis_run_id" UUID,
    "session_id" UUID,
    "title" VARCHAR(200) NOT NULL,
    "report_markdown" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "data_sources_code_key" ON "data_sources"("code");

-- CreateIndex
CREATE INDEX "ingestion_runs_source_id_started_at_idx" ON "ingestion_runs"("source_id", "started_at");

-- CreateIndex
CREATE INDEX "raw_draw_payloads_draw_date_payload_hash_idx" ON "raw_draw_payloads"("draw_date", "payload_hash");

-- CreateIndex
CREATE UNIQUE INDEX "draws_draw_date_key" ON "draws"("draw_date");

-- CreateIndex
CREATE INDEX "draws_station_code_draw_date_idx" ON "draws"("station_code", "draw_date");

-- CreateIndex
CREATE INDEX "draw_results_prize_code_last_2_digits_idx" ON "draw_results"("prize_code", "last_2_digits");

-- CreateIndex
CREATE INDEX "draw_results_last_2_digits_draw_id_idx" ON "draw_results"("last_2_digits", "draw_id");

-- CreateIndex
CREATE INDEX "draw_results_prize_code_result_value_idx" ON "draw_results"("prize_code", "result_value");

-- CreateIndex
CREATE UNIQUE INDEX "draw_results_draw_id_prize_code_sequence_no_key" ON "draw_results"("draw_id", "prize_code", "sequence_no");

-- CreateIndex
CREATE INDEX "analysis_runs_analysis_type_started_at_idx" ON "analysis_runs"("analysis_type", "started_at");

-- CreateIndex
CREATE INDEX "tool_executions_session_id_created_at_idx" ON "tool_executions"("session_id", "created_at");

-- AddForeignKey
ALTER TABLE "ingestion_runs" ADD CONSTRAINT "ingestion_runs_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "data_sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "raw_draw_payloads" ADD CONSTRAINT "raw_draw_payloads_ingestion_run_id_fkey" FOREIGN KEY ("ingestion_run_id") REFERENCES "ingestion_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "draws" ADD CONSTRAINT "draws_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "data_sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "draws" ADD CONSTRAINT "draws_raw_payload_id_fkey" FOREIGN KEY ("raw_payload_id") REFERENCES "raw_draw_payloads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "draw_results" ADD CONSTRAINT "draw_results_draw_id_fkey" FOREIGN KEY ("draw_id") REFERENCES "draws"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_quality_issues" ADD CONSTRAINT "data_quality_issues_ingestion_run_id_fkey" FOREIGN KEY ("ingestion_run_id") REFERENCES "ingestion_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_quality_issues" ADD CONSTRAINT "data_quality_issues_draw_id_fkey" FOREIGN KEY ("draw_id") REFERENCES "draws"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analysis_results" ADD CONSTRAINT "analysis_results_analysis_run_id_fkey" FOREIGN KEY ("analysis_run_id") REFERENCES "analysis_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_messages" ADD CONSTRAINT "agent_messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "agent_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tool_executions" ADD CONSTRAINT "tool_executions_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "agent_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_analysis_run_id_fkey" FOREIGN KEY ("analysis_run_id") REFERENCES "analysis_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "agent_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
