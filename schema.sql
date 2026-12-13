DROP TABLE IF EXISTS books;
CREATE TABLE books(id TEXT PRIMARY KEY,isbn13 TEXT UNIQUE,isbn10 TEXT,title TEXT NOT NULL,author TEXT,publisher TEXT,date TEXT,type TEXT,series TEXT,ndc TEXT,language TEXT,cover TEXT,status TEXT,summary TEXT,link TEXT,rank INTEGER,rankDate TEXT,source TEXT,created TEXT,updated TEXT,genres TEXT);
CREATE INDEX by_author ON books(author);
CREATE INDEX by_type ON books(type,status,date);
CREATE INDEX by_rank ON books(rank);
ALTER TABLE books ADD COLUMN chart INTEGER;
