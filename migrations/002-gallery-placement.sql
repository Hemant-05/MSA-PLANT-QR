ALTER TABLE gallery
  ADD COLUMN placement ENUM('home','garden','blog','shared') NOT NULL DEFAULT 'shared';
