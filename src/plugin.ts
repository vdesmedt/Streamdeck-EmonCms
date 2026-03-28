import streamDeck, { LogLevel } from "@elgato/streamdeck";
import { FeedValue } from "./actions/feed-value";

streamDeck.logger.setLevel(LogLevel.TRACE);
streamDeck.actions.registerAction(new FeedValue());
streamDeck.connect();
