.PHONY: install build check serve clean

PORT ?= 8000

install:
	npm install

build:
	npm run build

check:
	npm run check

serve: build
	python3 -m http.server $(PORT) --directory dist

clean:
	rm -rf dist

