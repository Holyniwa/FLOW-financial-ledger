@echo off
title Group Expense Splitter
color 0B

echo ===================================================
echo     Group Expense Splitter - Initializing...
echo ===================================================
echo.
echo PLEASE LEAVE THIS WINDOW OPEN while using the app.
echo Closing this window will stop the application.
echo.
echo Starting server and opening browser...
echo.

call npm run dev

echo.
echo Server has stopped.
pause
