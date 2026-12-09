-- 1. Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Clusters table (groups similar ideas together)
CREATE TABLE idea_clusters (
    id SERIAL PRIMARY KEY,
    merged_title VARCHAR(255),
    merged_proposal TEXT,
    status VARCHAR(50) DEFAULT 'collecting', -- 'collecting', 'merged', 'scored'
    idea_count INT DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Individual employee ideas + vector embeddings
CREATE TABLE ideas (
    id SERIAL PRIMARY KEY,
    cluster_id INT REFERENCES idea_clusters(id) ON DELETE SET NULL,
    employee_name VARCHAR(100),
    department VARCHAR(100),
    raw_content TEXT NOT NULL,
    embedding vector(1536), -- Matches OpenAI text-embedding-3-small dimensions
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create an HNSW index for fast cosine similarity searches
CREATE INDEX ON ideas USING hnsw (embedding vector_cosine_ops);

-- 4. Stage 3 Business Growth Rubric Scores
CREATE TABLE cluster_scores (
    id SERIAL PRIMARY KEY,
    cluster_id INT UNIQUE REFERENCES idea_clusters(id) ON DELETE CASCADE,
    executive_critique TEXT NOT NULL,
    feasibility_score INT CHECK (feasibility_score BETWEEN 1 AND 5),
    roi_potential_score INT CHECK (roi_potential_score BETWEEN 1 AND 5),
    strategic_alignment_score INT CHECK (strategic_alignment_score BETWEEN 1 AND 5),
    weighted_total NUMERIC(3, 2),
    recommended_next_step TEXT,
    scored_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

