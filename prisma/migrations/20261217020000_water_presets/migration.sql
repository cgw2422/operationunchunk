-- Water quick-add defaults: 8, 12, 16, 20 and 32 oz. Only preference rows still on the old,
-- never-customized default are updated; anyone who chose their own sizes keeps them.
ALTER TABLE "UserPreference" ALTER COLUMN "waterPresetsMl" SET DEFAULT ARRAY[237, 355, 473, 591, 946]::INTEGER[];
UPDATE "UserPreference" SET "waterPresetsMl" = ARRAY[237, 355, 473, 591, 946]::INTEGER[] WHERE "waterPresetsMl" = ARRAY[237, 473, 591, 946]::INTEGER[];
