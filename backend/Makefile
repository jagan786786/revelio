.DEFAULT_GOAL := help

DATABASE_URL ?= postgres://fairquote:fairquote@localhost:5432/fairquote?sslmode=disable

.PHONY: help
help: ## List the available targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-18s %s\n", $$1, $$2}'

.PHONY: run
run: ## Run the API (reads configuration from the environment)
	go run ./cmd/api

.PHONY: migrate
migrate: ## Apply database migrations
	DATABASE_URL=$(DATABASE_URL) go run ./cmd/migrate up

.PHONY: seed
seed: ## Apply migrations and load the Hyderabad demo catalogue
	DATABASE_URL=$(DATABASE_URL) go run ./cmd/migrate up -seed

.PHONY: build
build: ## Build the API and migrate binaries into ./bin
	CGO_ENABLED=0 go build -trimpath -o bin/api ./cmd/api
	CGO_ENABLED=0 go build -trimpath -o bin/migrate ./cmd/migrate

.PHONY: test
test: ## Run unit tests with the race detector
	go test -race ./...

.PHONY: test-integration
test-integration: ## Run Postgres integration tests (needs TEST_DATABASE_URL)
	go test -race -tags=integration ./...

.PHONY: lint
lint: ## gofmt check and go vet
	@test -z "$$(gofmt -l .)" || (gofmt -l . && echo "gofmt: files above need formatting" && exit 1)
	go vet ./...

.PHONY: check
check: lint test ## Everything CI runs, minus integration tests
