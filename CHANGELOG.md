# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **Photo backgrounds**: The Dashboard and each portfolio can have their own photo behind them, from a gallery of eight Unsplash photos or uploaded by the user, with controls to darken and blur it. Cards turn into glass over the photo. Settings and uploaded photos are kept in the browser and are not synced between devices.
- **Figure inside the photo**: The main amount sits between the sky and whatever is in front of it, such as a ridge or a skyline. Uploaded photos are analyzed on the device with Depth Anything V2 Small, downloaded from Hugging Face the first time. Decimal and thousands separators are never covered, and the amount stays in front when no framing keeps it readable.
- **3D icons in Stocky Academy**: Each course has an animated inflatable icon in the course list, on its own page and in the lesson intros. three.js loads only on those pages.

## [0.1.0] - 2025-12-16

### Added
- **Chart Comparison**: Added ability to compare two instruments on the price chart.
- **Performance Mode**: Added a toggle to switch between Price ($) and Performance (%) views.
- **Premium Legend**: Added a styled, interactive legend for the chart comparison.
- **News Reader View**: Implemented a "Reader View" for news articles to bypass iframe restrictions.
- **Sentiment Analysis**: Added sentiment analysis cards with AI-driven insights.

### Changed
- Refactored `PriceChart` component into smaller, single-responsibility components (`ChartControls`, `ChartVisualizer`, `useChartData`).
- Improved chart tooltip to show data for both compared instruments.
- Updated `InstrumentPage` to use the new `PriceChart` component.

### Fixed
- Fixed `React.Children.only` error in `InstrumentNewsSentimentCard`.
- Fixed iframe connection issues by replacing it with the Reader View.
