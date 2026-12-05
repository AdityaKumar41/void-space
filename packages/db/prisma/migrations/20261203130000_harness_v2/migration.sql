-- AlterTable
ALTER TABLE "learning_agent_runs" ADD COLUMN     "plan_version" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "state" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "workflow_version" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "harness_steps" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "key" VARCHAR(120) NOT NULL,
    "kind" VARCHAR(40) NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "status" VARCHAR(30) NOT NULL DEFAULT 'awaiting_approval',
    "intent" JSONB NOT NULL,
    "manifest" JSONB NOT NULL,
    "manifest_hash" VARCHAR(64) NOT NULL,
    "depends_on" JSONB NOT NULL DEFAULT '[]',
    "result" JSONB,
    "error" TEXT,
    "approved_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "lease_until" TIMESTAMP(3),
    "lease_token" UUID,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "harness_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "harness_approvals" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "step_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "manifest_hash" VARCHAR(64) NOT NULL,
    "decision" VARCHAR(20) NOT NULL,
    "request_key" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "harness_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "harness_outbox" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "operation_key" VARCHAR(160) NOT NULL,
    "queue" VARCHAR(40) NOT NULL DEFAULT 'learning',
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "available_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lease_until" TIMESTAMP(3),
    "dispatched_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "harness_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "harness_artifacts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "step_id" UUID NOT NULL,
    "kind" VARCHAR(40) NOT NULL,
    "reference_id" UUID,
    "result" JSONB NOT NULL,
    "fingerprint" VARCHAR(64) NOT NULL,
    "review_status" VARCHAR(20) NOT NULL DEFAULT 'unreviewed',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "harness_artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "harness_usage" (
    "expires_at" TIMESTAMP(3) NOT NULL,
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "step_id" UUID,
    "provider" VARCHAR(40) NOT NULL,
    "model" VARCHAR(160) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'reserved',
    "input_tokens" INTEGER NOT NULL DEFAULT 0,
    "output_tokens" INTEGER NOT NULL DEFAULT 0,
    "reserved_tokens" INTEGER NOT NULL DEFAULT 0,
    "elapsed_ms" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "harness_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "harness_feedback" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "artifact_id" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "reason" VARCHAR(2000) NOT NULL DEFAULT '',
    "correction" VARCHAR(8000) NOT NULL DEFAULT '',
    "consent" BOOLEAN NOT NULL DEFAULT false,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "harness_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "harness_governance" (
    "id" UUID NOT NULL,
    "kind" VARCHAR(30) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'draft',
    "version" INTEGER NOT NULL DEFAULT 1,
    "parent_id" UUID,
    "actor_id" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "harness_governance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "harness_steps_tenant_id_owner_id_status_idx" ON "harness_steps"("tenant_id", "owner_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "harness_steps_run_id_key_key" ON "harness_steps"("run_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "harness_approvals_step_id_revision_key" ON "harness_approvals"("step_id", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "harness_approvals_owner_id_request_key_key" ON "harness_approvals"("owner_id", "request_key");

-- CreateIndex
CREATE UNIQUE INDEX "harness_outbox_operation_key_key" ON "harness_outbox"("operation_key");

-- CreateIndex
CREATE INDEX "harness_outbox_status_available_at_idx" ON "harness_outbox"("status", "available_at");

-- CreateIndex
CREATE UNIQUE INDEX "harness_artifacts_step_id_key" ON "harness_artifacts"("step_id");

-- CreateIndex
CREATE INDEX "harness_artifacts_tenant_id_owner_id_run_id_idx" ON "harness_artifacts"("tenant_id", "owner_id", "run_id");

-- CreateIndex
CREATE INDEX "harness_usage_tenant_id_run_id_idx" ON "harness_usage"("tenant_id", "run_id");

-- CreateIndex
CREATE INDEX "harness_feedback_tenant_id_owner_id_artifact_id_idx" ON "harness_feedback"("tenant_id", "owner_id", "artifact_id");

-- CreateIndex
CREATE INDEX "harness_governance_kind_status_created_at_idx" ON "harness_governance"("kind", "status", "created_at");


CREATE UNIQUE INDEX learning_agent_runs_owner_key ON learning_agent_runs(id,tenant_id,owner_id);
CREATE UNIQUE INDEX harness_steps_owner_key ON harness_steps(id,run_id,tenant_id,owner_id);
CREATE UNIQUE INDEX harness_artifacts_owner_key ON harness_artifacts(id,tenant_id,owner_id);
ALTER TABLE harness_steps ADD FOREIGN KEY(run_id,tenant_id,owner_id) REFERENCES learning_agent_runs(id,tenant_id,owner_id) ON DELETE CASCADE;
ALTER TABLE harness_approvals ADD FOREIGN KEY(step_id,run_id,tenant_id,owner_id) REFERENCES harness_steps(id,run_id,tenant_id,owner_id) ON DELETE CASCADE;
ALTER TABLE harness_artifacts ADD FOREIGN KEY(step_id,run_id,tenant_id,owner_id) REFERENCES harness_steps(id,run_id,tenant_id,owner_id) ON DELETE CASCADE;
ALTER TABLE harness_outbox ADD FOREIGN KEY(run_id,tenant_id,owner_id) REFERENCES learning_agent_runs(id,tenant_id,owner_id) ON DELETE CASCADE;
ALTER TABLE harness_usage ADD FOREIGN KEY(run_id,tenant_id,owner_id) REFERENCES learning_agent_runs(id,tenant_id,owner_id) ON DELETE CASCADE;
ALTER TABLE harness_feedback ADD FOREIGN KEY(artifact_id,tenant_id,owner_id) REFERENCES harness_artifacts(id,tenant_id,owner_id) ON DELETE CASCADE;
