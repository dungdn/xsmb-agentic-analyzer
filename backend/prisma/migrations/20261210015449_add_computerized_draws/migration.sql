-- CreateTable
CREATE TABLE "computerized_draws" (
    "id" UUID NOT NULL,
    "game_type" VARCHAR(30) NOT NULL,
    "draw_date" DATE NOT NULL,
    "part_1" VARCHAR(4) NOT NULL,
    "part_2" CHAR(2),
    "part_3" CHAR(3),
    "full_code" VARCHAR(16) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'verified',
    "source_id" UUID,
    "raw_payload" JSONB NOT NULL,
    "payload_hash" VARCHAR(128) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "computerized_draws_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "computerized_draws_game_type_draw_date_idx" ON "computerized_draws"("game_type", "draw_date");

-- CreateIndex
CREATE UNIQUE INDEX "computerized_draws_game_type_draw_date_key" ON "computerized_draws"("game_type", "draw_date");
