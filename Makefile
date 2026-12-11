# INFINITIX developer tasks. Run `make help`.
SHELL := /bin/bash
.SHELLFLAGS := -Eeuo pipefail -c
PYTHON ?= python3
VERSION := $(shell cat VERSION)

.PHONY: help install-test test test-py test-js lint version zip

help: ## List the targets
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-14s %s\n", $$1, $$2}'

install-test: ## Install the test requirements into the current Python environment
	$(PYTHON) -m pip install -r requirements_test.txt

test: test-py test-js ## Run every automated test

test-py: ## Python tests (Home Assistant test harness, repository hygiene)
	$(PYTHON) -m pytest -q

test-js: ## Frontend unit tests (Node 20+)
	node --test tests/js/*.test.mjs

lint: ## Syntax errors and undefined names only (style cleanup is planned separately)
	ruff check --isolated --select E9,F63,F7,F82 custom_components tests tools

version: ## Print the version from VERSION
	@echo $(VERSION)

zip: ## Build dist/infinitix-smart-home-VERSION.zip exactly like the release workflow
	rm -rf dist && mkdir -p dist
	cd custom_components && zip -qr "../dist/infinitix-smart-home-$(VERSION).zip" infinitix -x "*/__pycache__/*"
	cd dist && sha256sum "infinitix-smart-home-$(VERSION).zip" > SHA256SUMS
	@cat dist/SHA256SUMS
