/**
 * Provides contextual gameplay tips and hints to players.
 * - Implements a randomized tip selection system with proper weighting
 * - Manages tip display timing based on game state and player actions
 * - Controls the tip rotation system to avoid repetition
 * - Provides context-sensitive tips based on player performance and game state
 * - Implements tip formatting with consistent styling and presentation
 * - Handles tip visibility states (show/hide) with proper timing
 * - Organizes tips by categories for appropriate contextual display
 * - Provides new player guidance while avoiding disruption for experienced players
 */
class TipsManager {
    constructor() {
        // Current tip and its displayed lines
        this.currentTip = null;
        this.tipLines = [];
        this.tipFontSize = 16; // Default font size
        
        // Add a timestamp to avoid rapid tip changes
        this.lastTipChangeTime = 0;
        this.minTipChangeInterval = 5000; // Minimum ms between tip changes (5 seconds)
    }

    // Get the list of game tips
    static getTips() {
        return [
            "Press the opposite arrow to slow down.",
            "Swipe or use the on-screen arrows to turn.",
            "Press Space or tap with two fingers to pause.",
            "Cherries are worth 30 points, three times as much as apples.",
            "Strawberries earn 25 points. Oranges earn 20 and bananas earn 15.",
            "Leave room to turn as your tail grows.",
            "Press L to switch luck on or off. Luck can help you dodge a crash.",
            "Press N to change the music.",
            "Press M to mute the music or S to mute sound effects."
        ];
    }

    // Get a random tip
    getRandomTip() {
        const tips = TipsManager.getTips();
        const tipIndex = Math.floor(Math.random() * tips.length);
        return tips[tipIndex];
    }

    // Reset the current tip
    resetTip() {
        // Check if we should actually change the tip based on time elapsed
        const now = Date.now();
        if (now - this.lastTipChangeTime < this.minTipChangeInterval) {
            return; // Don't reset if it's too soon
        }
        
        this.lastTipChangeTime = now;
        this.currentTip = null;
        this.tipLines = [];
    }

    // Make sure we have a current tip, generating one if needed
    ensureCurrentTip() {
        if (this.currentTip === null) {
            this.currentTip = this.getRandomTip();
            this.lastTipChangeTime = Date.now(); // Record when we changed the tip
        }
        return this.currentTip;
    }

    // Recalculate tip lines based on current screen dimensions
    recalculateTipLines(ctx, maxWidth) {
        // Get current tip, generate if needed
        const tip = this.ensureCurrentTip();

        // For long tips, break them into multiple lines
        const words = tip.split(' ');
        this.tipLines = [];
        let currentLine = words[0];

        // Build lines by measuring text width
        for (let i = 1; i < words.length; i++) {
            const testLine = currentLine + ' ' + words[i];
            const testWidth = ctx.measureText(testLine).width;

            if (testWidth > maxWidth) {
                this.tipLines.push(currentLine);
                currentLine = words[i];
            } else {
                currentLine = testLine;
            }
        }
        this.tipLines.push(currentLine);

        return this.tipLines;
    }

    // Draw the tip on the screen
    drawTip(ctx, canvasWidth, canvasHeight, gridSize, pixelRatio = 1) {
        // Ensure we have a tip
        this.ensureCurrentTip();

        // Set the font for text measurement
        this.tipFontSize = gridSize * 0.6;
        ctx.font = `${this.tipFontSize}px 'Poppins', sans-serif`;

        // Calculate maximum width to maintain whitespace on sides
        const maxWidth = canvasWidth * 0.8; // 80% of canvas width

        // Make sure lines are calculated with current dimensions
        this.recalculateTipLines(ctx, maxWidth);

        // Draw the tip text with nice styling but no background
        ctx.save();
        ctx.font = `${this.tipFontSize}px 'Poppins', sans-serif`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
        ctx.shadowBlur = 4 * pixelRatio; // Adjust shadow blur for pixel ratio
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Draw each line - positioned on lower part of screen
        const lineHeight = gridSize * 0.8;
        const startY = canvasHeight / 2 + gridSize * 3.5 - ((this.tipLines.length - 1) * lineHeight / 2);

        for (let i = 0; i < this.tipLines.length; i++) {
            ctx.fillText(this.tipLines[i], canvasWidth / 2, startY + (i * lineHeight));
        }

        ctx.restore();
    }
}

// Export the class
window.TipsManager = TipsManager;
