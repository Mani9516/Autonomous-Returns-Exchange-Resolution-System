"""
Discord Bot for Returns & Exchange System
Sends real-time notifications to a Discord server and handles
admin commands for case escalation and review.
"""
import os
import asyncio
import logging
from typing import Optional
import discord
from discord.ext import commands
from discord import app_commands

logger = logging.getLogger(__name__)

# Bot configuration
DISCORD_TOKEN = os.getenv("DISCORD_BOT_TOKEN", "")
ADMIN_CHANNEL_ID = int(os.getenv("DISCORD_ADMIN_CHANNEL_ID", "0"))
NOTIFICATIONS_CHANNEL_ID = int(os.getenv("DISCORD_NOTIFICATIONS_CHANNEL_ID", "0"))

# Status color mapping
STATUS_COLORS = {
    "approved": discord.Color.green(),
    "rejected": discord.Color.red(),
    "under_review": discord.Color.yellow(),
    "escalated": discord.Color.orange(),
    "processing": discord.Color.blue(),
    "refunded": discord.Color.purple(),
}

intents = discord.Intents.default()
intents.message_content = True
bot = commands.Bot(command_prefix="!", intents=intents)


@bot.event
async def on_ready():
    logger.info(f"✅ Discord Bot connected as {bot.user.name}")
    try:
        synced = await bot.tree.sync()
        logger.info(f"Synced {len(synced)} slash commands.")
    except Exception as e:
        logger.error(f"Failed to sync commands: {e}")


# ─── Slash Commands ────────────────────────────────────────────────────────────

@bot.tree.command(name="case_status", description="Get the current status of a return case.")
@app_commands.describe(case_id="The case ID (e.g., CASE-10029)")
async def case_status(interaction: discord.Interaction, case_id: str):
    """Fetch case status from the backend API."""
    import aiohttp
    api_url = os.getenv("BACKEND_URL", "http://backend:8000")
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(f"{api_url}/api/v1/returns/{case_id}/status") as resp:
                data = await resp.json()

        color = STATUS_COLORS.get(data.get("status", "processing"), discord.Color.blurple())
        embed = discord.Embed(
            title=f"📦 Case: {case_id}",
            color=color
        )
        embed.add_field(name="Status", value=data.get("status", "N/A").replace("_", " ").title(), inline=True)
        embed.add_field(name="Confidence", value=f"{data.get('confidence_score', 0):.0%}", inline=True)
        embed.add_field(name="Active Agent", value=data.get("active_agent", "N/A"), inline=False)
        embed.set_footer(text="Autonomous Returns & Exchange System")
        await interaction.response.send_message(embed=embed)

    except Exception as e:
        await interaction.response.send_message(
            f"❌ Failed to fetch case `{case_id}`: {str(e)}", ephemeral=True
        )


@bot.tree.command(name="approve_case", description="[Admin] Manually approve a return case.")
@app_commands.describe(case_id="The case ID to approve", reason="Reason for manual approval")
async def approve_case(interaction: discord.Interaction, case_id: str, reason: str = "Manual admin approval"):
    """Human-in-the-loop manual approval command."""
    # Check admin role
    if not any(role.name in ["Admin", "Returns-Manager"] for role in interaction.user.roles):
        await interaction.response.send_message("❌ Insufficient permissions.", ephemeral=True)
        return

    import aiohttp
    api_url = os.getenv("BACKEND_URL", "http://backend:8000")
    try:
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{api_url}/api/v1/returns/{case_id}/decision",
                json={"decision": "approved", "reason": reason, "approved_by": str(interaction.user)}
            ) as resp:
                data = await resp.json()

        embed = discord.Embed(
            title=f"✅ Case {case_id} Approved",
            description=f"**Reason:** {reason}",
            color=discord.Color.green()
        )
        embed.add_field(name="Approved By", value=str(interaction.user), inline=True)
        embed.set_footer(text="Human-in-the-Loop Decision Recorded")
        await interaction.response.send_message(embed=embed)

    except Exception as e:
        await interaction.response.send_message(f"❌ Error approving case: {e}", ephemeral=True)


@bot.tree.command(name="escalate_case", description="[Admin] Escalate a case for senior review.")
@app_commands.describe(case_id="The case ID", priority="Priority level: HIGH, MEDIUM, LOW")
async def escalate_case(interaction: discord.Interaction, case_id: str, priority: str = "HIGH"):
    embed = discord.Embed(
        title=f"🚨 Case Escalated: {case_id}",
        description=f"Priority: **{priority}**\nEscalated by: {interaction.user.mention}",
        color=discord.Color.orange()
    )
    embed.add_field(name="Action Required", value="Senior reviewer must assess this case within 2 hours.")
    await interaction.response.send_message(embed=embed)

    # Notify admin channel
    if ADMIN_CHANNEL_ID:
        channel = bot.get_channel(ADMIN_CHANNEL_ID)
        if channel:
            await channel.send(f"@here Case **{case_id}** has been escalated ({priority}).", embed=embed)


# ─── Utility Functions ─────────────────────────────────────────────────────────

async def notify_new_case(case_id: str, order_number: str, reason: str, confidence: float):
    """Called by the backend to push notifications to Discord."""
    if not NOTIFICATIONS_CHANNEL_ID:
        return
    channel = bot.get_channel(NOTIFICATIONS_CHANNEL_ID)
    if not channel:
        return

    color = discord.Color.green() if confidence > 0.85 else (
        discord.Color.yellow() if confidence > 0.60 else discord.Color.red()
    )
    embed = discord.Embed(title=f"🆕 New Return Case: {case_id}", color=color)
    embed.add_field(name="Order #", value=order_number, inline=True)
    embed.add_field(name="Reason", value=reason, inline=True)
    embed.add_field(name="AI Confidence", value=f"{confidence:.0%}", inline=True)
    embed.set_footer(text="Autonomous Returns & Exchange System")
    await channel.send(embed=embed)


def run_bot():
    """Start the Discord bot."""
    if not DISCORD_TOKEN:
        logger.warning("DISCORD_BOT_TOKEN not set. Discord bot will not start.")
        return
    bot.run(DISCORD_TOKEN)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    run_bot()
