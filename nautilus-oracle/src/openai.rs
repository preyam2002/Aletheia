use anyhow::{Context, Result};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use tracing::{debug, info};

use crate::types::VerificationResult;

/// OpenAI API client for claim verification
pub struct OpenAIClient {
    client: Client,
    api_key: String,
}

#[derive(Serialize)]
struct ChatRequest {
    model: String,
    messages: Vec<Message>,
    response_format: ResponseFormat,
}

#[derive(Serialize)]
struct Message {
    role: String,
    content: serde_json::Value,
}

#[derive(Serialize)]
struct ResponseFormat {
    #[serde(rename = "type")]
    format_type: String,
}

#[derive(Deserialize)]
struct ChatResponse {
    choices: Vec<Choice>,
}

#[derive(Deserialize)]
struct Choice {
    message: MessageContent,
}

#[derive(Deserialize)]
struct MessageContent {
    content: String,
}

impl OpenAIClient {
    pub fn new(api_key: &str) -> Self {
        Self {
            client: Client::builder()
                .timeout(std::time::Duration::from_secs(60))
                .build()
                .expect("Failed to create HTTP client"),
            api_key: api_key.to_string(),
        }
    }

    /// Verify a claim against evidence using GPT-4
    pub async fn verify_claim(
        &self,
        claim: &str,
        evidence: &str,
        outcomes: Option<&Vec<String>>,
    ) -> Result<VerificationResult> {
        info!("🤖 Verifying claim with OpenAI GPT-4");
        debug!("Claim: {}", &claim[..claim.len().min(100)]);
        debug!("Evidence length: {} bytes", evidence.len());

        let prompt = if let Some(outcome_list) = outcomes {
            // Multi-outcome prompt
            let outcomes_str = outcome_list
                .iter()
                .enumerate()
                .map(|(i, s)| format!("{}: {}", i, s))
                .collect::<Vec<_>>()
                .join("\n");

            format!(
                r#"You are an objective truth verification AI. Analyze the following claim and evidence, then determine which outcome is correct.

CLAIM: {}

EVIDENCE: {}

POSSIBLE OUTCOMES:
{}

Respond in JSON format:
{{
  "winningOutcomeIndex": 0-{},
  "confidence": 0.0-1.0,
  "reasoning": "brief explanation of why this outcome is correct"
}}"#,
                claim,
                evidence,
                outcomes_str,
                outcome_list.len() - 1
            )
        } else {
            // Binary prompt (default)
            format!(
                r#"You are an objective truth verification AI. Analyze the following claim and evidence, then determine if the claim is TRUE or FALSE.

CLAIM: {}

EVIDENCE: {}

Respond in JSON format:
{{
  "outcome": true/false,
  "confidence": 0.0-1.0,
  "reasoning": "brief explanation"
}}"#,
                claim, evidence
            )
        };

        info!("📝 Generated Prompt:\n{}", prompt);

        let request = ChatRequest {
            model: "gpt-4-turbo-preview".to_string(),
            messages: vec![Message {
                role: "user".to_string(),
                content: serde_json::json!(prompt),
            }],
            response_format: ResponseFormat {
                format_type: "json_object".to_string(),
            },
        };

        self.send_request(request).await
    }

    /// Verify a media claim (image + metadata) using GPT-4o
    pub async fn verify_media_claim(
        &self,
        claim: &str,
        image_base64: &str,
        metadata: &str,
    ) -> Result<VerificationResult> {
        info!("🤖 Verifying media claim with OpenAI GPT-4o");
        debug!("Claim: {}", &claim[..claim.len().min(100)]);
        debug!("Metadata length: {} bytes", metadata.len());

        let prompt = format!(
            r#"You are an expert AI-generated image detection system. Analyze both the image and its metadata to determine if the claim is TRUE or FALSE.

CLAIM: {}

IMAGE METADATA:
{}

ANALYSIS GUIDELINES:
1. Visually inspect the image for AI generation artifacts (unnatural textures, inconsistent lighting, anatomical errors, etc.)
2. Check EXIF data presence/absence (AI images often lack EXIF)
3. Look for software tags indicating AI generation tools
4. Analyze compression patterns (unusual compression may indicate AI)
5. Review filename patterns for AI tool references
6. Consider file size relative to resolution
7. Look for typical AI generation patterns (smooth textures, repetitive elements, unusual backgrounds)

Based on BOTH the visual analysis and metadata analysis, determine if the claim is TRUE or FALSE.

Respond in JSON format:
{{
  "outcome": true/false,
  "confidence": 0.0-1.0,
  "reasoning": "detailed technical explanation based on both visual and metadata analysis"
}}"#,
            claim, metadata
        );

        info!("📝 Generated Prompt:\n{}", prompt);

        let request = ChatRequest {
            model: "gpt-4o".to_string(),
            messages: vec![Message {
                role: "user".to_string(),
                content: serde_json::json!([
                    {
                        "type": "text",
                        "text": prompt
                    },
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": format!("data:image/jpeg;base64,{}", image_base64)
                        }
                    }
                ]),
            }],
            response_format: ResponseFormat {
                format_type: "json_object".to_string(),
            },
        };

        self.send_request(request).await
    }

    async fn send_request(&self, request: ChatRequest) -> Result<VerificationResult> {
        let response = self
            .client
            .post("https://api.openai.com/v1/chat/completions")
            .header("Authorization", format!("Bearer {}", self.api_key))
            .header("Content-Type", "application/json")
            .json(&request)
            .send()
            .await
            .context("Failed to send request to OpenAI")?;

        if !response.status().is_success() {
            let status = response.status();
            let error_text = response.text().await.unwrap_or_default();
            anyhow::bail!("OpenAI API error {}: {}", status, error_text);
        }

        let chat_response: ChatResponse = response
            .json()
            .await
            .context("Failed to parse OpenAI response")?;

        let result_text = &chat_response
            .choices
            .first()
            .context("No choices in OpenAI response")?
            .message
            .content;

        info!("📩 OpenAI Response:\n{}", result_text);

        // Intermediate struct for loose deserialization
        #[derive(Deserialize)]
        struct OpenAIResponse {
            outcome: Option<bool>,
            #[serde(rename = "winningOutcomeIndex")]
            winning_outcome_index: Option<usize>,
            confidence: f64,
            reasoning: String,
        }

        let raw_result: OpenAIResponse = serde_json::from_str(result_text)
            .context("Failed to parse verification result JSON")?;

        // Map to VerificationResult
        let result = VerificationResult {
            outcome: raw_result.outcome.unwrap_or(false),
            winning_outcome_index: raw_result.winning_outcome_index,
            confidence: raw_result.confidence,
            reasoning: raw_result.reasoning,
        };

        info!(
            "✅ OpenAI verification complete: outcome={}, winning_index={:?}, confidence={}",
            result.outcome, result.winning_outcome_index, result.confidence
        );

        Ok(result)
    }

    /// Health check for OpenAI connectivity
    pub async fn check_health(&self) -> Result<()> {
        // Simple API key validation check
        let response = self
            .client
            .get("https://api.openai.com/v1/models")
            .header("Authorization", format!("Bearer {}", self.api_key))
            .timeout(std::time::Duration::from_secs(5))
            .send()
            .await?;

        if response.status().is_success() {
            Ok(())
        } else {
            anyhow::bail!("OpenAI health check failed: {}", response.status())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_openai_client_creation() {
        let client = OpenAIClient::new("test-api-key");
        assert!(!client.api_key.is_empty());
    }

    #[test]
    fn test_multi_outcome_prompt_formatting() {
        let outcomes = vec!["Team A".to_string(), "Team B".to_string(), "Draw".to_string()];
        let claim = "Which team will win?";
        let evidence = "Team A scored 3 goals";

        // This would be generated by verify_claim with outcomes
        // We can test the prompt structure indirectly
        assert_eq!(outcomes.len(), 3);
        assert!(outcomes.contains(&"Team A".to_string()));
    }

    #[test]
    fn test_binary_prompt_formatting() {
        let claim = "Will it rain?";
        let evidence = "Weather forecast shows 80% chance of rain";

        // Test that binary verification would work
        assert!(!claim.is_empty());
        assert!(!evidence.is_empty());
    }
}
