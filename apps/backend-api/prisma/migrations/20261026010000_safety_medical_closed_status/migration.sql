-- Medical Information tickets can be closed by staff (QA #34).
ALTER TYPE "safety_medical_status_enum" ADD VALUE IF NOT EXISTS 'closed';
