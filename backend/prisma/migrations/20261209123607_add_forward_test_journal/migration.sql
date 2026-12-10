-- CreateTable
CREATE TABLE "forward_test_entries" (
    "id" UUID NOT NULL,
    "as_of_date" DATE NOT NULL,
    "algorithm_version" VARCHAR(60) NOT NULL,
    "top_de" JSONB NOT NULL,
    "top_de_3_cang" JSONB NOT NULL,
    "top_lo" JSONB NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "evaluated_draw_date" DATE,
    "actual_de" CHAR(2),
    "actual_de_3_cang" CHAR(3),
    "de_hit" BOOLEAN,
    "de_3_cang_hit" BOOLEAN,
    "lo_hits_count" INTEGER,
    "lo_hit_numbers" JSONB,
    "evaluated_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "forward_test_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "forward_test_entries_as_of_date_status_idx" ON "forward_test_entries"("as_of_date", "status");
