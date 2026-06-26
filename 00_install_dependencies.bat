@echo off
echo ==============================================================
echo  Installing Node.js dependencies (@anthropic-ai/sdk, chalk, ...)
echo ==============================================================
npm install
echo.
echo --------------------------------------------------------------
echo  Next: set your Anthropic API key before running.
echo    - set the ANTHROPIC_API_KEY environment variable, or
echo    - edit the API_KEY constant in spaceship-generator.js
echo    Get a key at: https://console.anthropic.com/settings/keys
echo --------------------------------------------------------------
echo.
@pause
