BEGIN;
CREATE TABLE hospitals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    address VARCHAR(255) NOT NULL,
    phone_number VARCHAR(20),
    email VARCHAR(255) UNIQUE,

    CONSTRAINT chk_hospital_contact
    CHECK (phone_number IS NOT NULL OR email IS NOT NULL),
    code VARCHAR(50) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE patients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    demo_id VARCHAR(50) NOT NULL UNIQUE,
    display_name VARCHAR(150) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(100) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL,
    patient_id UUID UNIQUE,
    hospital_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_user_patient
        FOREIGN KEY (patient_id)
        REFERENCES patients(id),

    CONSTRAINT fk_user_hospital
        FOREIGN KEY (hospital_id)
        REFERENCES hospitals(id),

    CONSTRAINT chk_user_role
        CHECK (role IN ('patient', 'doctor')),

    CONSTRAINT chk_user_relationship
        CHECK (
            (role = 'patient' AND patient_id IS NOT NULL AND hospital_id IS NULL)
            OR
            (role = 'doctor' AND patient_id IS NULL AND hospital_id IS NOT NULL)
        )
);
-- Index for finding users by hospital
CREATE INDEX idx_users_hospital_id
ON users(hospital_id);

-- Index for finding users by role
CREATE INDEX idx_users_role
ON users(role);
COMMIT;
