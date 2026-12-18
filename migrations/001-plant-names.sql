ALTER TABLE plants
  ADD COLUMN hindi_name VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL AFTER name,
  ADD COLUMN botanical_name VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL AFTER hindi_name;
