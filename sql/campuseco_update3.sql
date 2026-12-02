-- Task H: save each package's delivery location preference
ALTER TABLE packages
    ADD COLUMN delivery_preference VARCHAR(50) NOT NULL DEFAULT 'Front Desk';
