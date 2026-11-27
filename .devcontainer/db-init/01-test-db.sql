-- Separate database for automated tests, so they never touch dev data.
-- Runs only when the pgdata volume is created for the first time.
CREATE DATABASE ku_test OWNER ku;
