-- Stores the recipient's electronic sign-off for each package

ALTER TABLE packages
    ADD COLUMN signed_by VARCHAR(100) NULL,
    ADD COLUMN signed_at TIMESTAMP NULL DEFAULT NULL;