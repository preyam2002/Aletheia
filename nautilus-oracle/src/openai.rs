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
    content: String,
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
    pub async fn verify_claim(&self, claim: &str, evidence: &str) -> Result<VerificationResult> {
        info!("🤖 Verifying claim with OpenAI GPT-4");
        debug!("Claim: {}", &claim[..claim.len().min(100)]);
        debug!("Evidence length: {} bytes", evidence.len());

        let prompt = format!(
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
        );

        let request = ChatRequest {
            model: "gpt-4-turbo-preview".to_string(),
            messages: vec![Message {
                role: "user".to_string(),
                content: prompt,
            }],
            response_format: ResponseFormat {
                format_type: "json_object".to_string(),
            },
        };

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

        let result: VerificationResult = serde_json::from_str(result_text)
            .context("Failed to parse verification result JSON")?;

        info!(
            "✅ OpenAI verification complete: outcome={}, confidence={}",
            result.outcome, result.confidence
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
}
