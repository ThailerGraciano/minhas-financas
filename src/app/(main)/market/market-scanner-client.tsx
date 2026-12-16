'use client';

import { MarketReceiptData, processMarketReceipt, saveMarketReceipt } from '@/app/actions/market';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { SYSTEM_PROMPT } from '@/lib/prompts';
import { Camera, Check, Copy, FileText, ScanLine, Upload } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { ReceiptReviewGrid } from './receipt-review-grid';

export function MarketScannerClient() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [result, setResult] = useState<MarketReceiptData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const readerResult = reader.result as string;
        // O resultado vem como "data:image/jpeg;base64,/9j/4AAQSkZJRg..."
        // Precisamos extrair apenas o base64 para enviar ao Gemini
        const base64 = readerResult.split(',')[1];
        resolve(base64);
      };
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  };

  const handleImageProcess = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const base64 = await fileToBase64(file);
      const res = await processMarketReceipt({
        type: 'image',
        base64,
        mimeType: file.type,
      });

      if (res.success) {
        setResult(res.data);
      } else {
        setError(res.error);
      }
    } catch {
      setError('Erro inesperado ao processar a imagem.');
    } finally {
      setLoading(false);
      // Reseta o input para permitir enviar a mesma imagem novamente se necessário
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleTextProcess = async () => {
    if (!textInput.trim()) {
      setError('Por favor, insira o texto do cupom fiscal ou o JSON gerado.');
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    // Tenta fazer o parse caso o usuário tenha colado diretamente o JSON de outra IA
    try {
      const jsonStart = textInput.indexOf('{');
      const jsonEnd = textInput.lastIndexOf('}') + 1;

      if (jsonStart !== -1 && jsonEnd !== -1) {
        const potentialJson = textInput.substring(jsonStart, jsonEnd);
        const parsed: unknown = JSON.parse(potentialJson);
        if (
          typeof parsed === 'object' &&
          parsed !== null &&
          'items' in parsed &&
          Array.isArray((parsed as { items?: unknown }).items)
        ) {
          setResult(parsed as MarketReceiptData);
          setLoading(false);
          return;
        }
      }
    } catch {
      // Ignora erro de parse, pois significa que é texto livre que vai pra nossa IA
    }

    try {
      const res = await processMarketReceipt({
        type: 'text',
        text: textInput,
      });

      if (res.success) {
        setResult(res.data);
      } else {
        setError(res.error);
      }
    } catch {
      setError('Erro inesperado ao processar o texto.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(SYSTEM_PROMPT);
      setCopiedPrompt(true);
      toast.success('Prompt copiado com sucesso! Cole na IA de sua preferência.');
      window.setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      toast.error('Não foi possível copiar o prompt para a área de transferência.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
          <ScanLine className="size-4" />
        </div>
        <div className="space-y-0.5">
          <h2 className="text-section-title text-foreground">Leitor Inteligente de Cupom Fiscal</h2>
          <p className="text-subtitle">
            Envie a foto ou o texto do seu cupom fiscal e a inteligência artificial extrai e categoriza tudo
            automaticamente.
          </p>
        </div>
      </div>

      <Tabs defaultValue="image" className="w-full space-y-4">
        <TabsList variant="glass" className="grid w-full grid-cols-2">
          <TabsTrigger value="image">
            <Camera className="size-4" />
            <span>Imagem / Câmera</span>
          </TabsTrigger>
          <TabsTrigger value="text">
            <FileText className="size-4" />
            <span>Texto Manual</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="image">
          <Card variant="glass">
            <CardHeader>
              <CardTitle className="text-section-title">Tirar Foto ou Fazer Upload</CardTitle>
              <CardDescription>
                Tire uma foto clara do cupom fiscal usando a câmera do seu celular ou envie um arquivo.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center justify-center py-8 space-y-4">
              <input
                type="file"
                accept="image/*"
                capture="environment"
                ref={fileInputRef}
                className="hidden"
                onChange={handleImageProcess}
              />

              <div className="flex flex-col sm:flex-row gap-3 w-full justify-center">
                <Button
                  size="lg"
                  className="w-full sm:w-auto"
                  onClick={() => fileInputRef.current?.click()}
                  isLoading={loading}
                  disabled={loading}
                >
                  {!loading && <Camera className="size-4" />}
                  {loading ? 'Processando Imagem...' : 'Abrir Câmera / Upload'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="text">
          <Card variant="glass">
            <CardHeader className="space-y-3">
              <div className="space-y-1">
                <CardTitle className="text-section-title">Colar Texto Manualmente</CardTitle>
                <CardDescription>
                  Copie e cole o texto de um cupom fiscal eletrônico ou digite os itens manualmente.
                </CardDescription>
              </div>

              <Accordion
                type="single"
                collapsible
                className="w-full rounded-2xl border border-primary/25 bg-primary/8 px-4"
              >
                <AccordionItem value="prompt" className="border-none">
                  <AccordionTrigger className="py-3 text-sm font-semibold hover:no-underline text-primary">
                    Prefere usar outra Inteligência Artificial (ChatGPT, Claude)?
                  </AccordionTrigger>
                  <AccordionContent className="space-y-3 pt-1 pb-4">
                    <p className="text-sm text-text-secondary">
                      Copie o prompt exato clicando no botão abaixo, envie para a IA de sua preferência junto com a
                      foto ou texto do cupom e <strong className="text-primary">cole apenas o resultado (JSON)</strong>{' '}
                      na caixa de texto abaixo. O sistema reconhece o JSON automaticamente.
                    </p>
                    <div className="relative">
                      <pre className="surface-base rounded-2xl p-4 pr-24 text-xs font-mono text-text-secondary max-h-60 overflow-y-auto whitespace-pre-wrap select-all">
                        {SYSTEM_PROMPT}
                      </pre>
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        className="absolute top-3 right-3"
                        onClick={() => void handleCopyPrompt()}
                        aria-label="Copiar prompt para área de transferência"
                      >
                        {copiedPrompt ? (
                          <>
                            <Check className="size-3.5 text-income" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="size-3.5" />
                            <span>Copiar</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea
                placeholder="Cole o texto do cupom fiscal ou o JSON final gerado por outra IA aqui..."
                className="min-h-[220px] text-sm"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                disabled={loading}
              />
              <Button
                onClick={handleTextProcess}
                isLoading={loading}
                disabled={loading || !textInput.trim()}
                className="w-full"
              >
                {!loading && <Upload className="size-4" />}
                {loading ? 'Processando Texto...' : 'Processar Texto'}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {error && (
        <div className="rounded-2xl border border-expense-border bg-expense-soft px-4 py-3 text-sm font-medium text-expense">
          {error}
        </div>
      )}

      {result && (
        <Card variant="glass" className="border-primary/25 mt-6">
          <CardHeader>
            <CardTitle className="text-section-title">Revisão dos Dados Extraídos</CardTitle>
            <CardDescription>
              Verifique e ajuste os dados se necessário. A IA pode ocasionalmente cometer erros em cupons amassados.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ReceiptReviewGrid
              initialData={result}
              isSaving={isSaving}
              onSave={async (finalData, selectedTxIds) => {
                setIsSaving(true);
                setError(null);
                try {
                  const res = await saveMarketReceipt(finalData, selectedTxIds);
                  if (res.success) {
                    toast.success('Compra salva e vinculada com sucesso!');
                    setResult(null);
                    setTextInput('');
                    router.refresh();
                  } else {
                    const message = res.error || 'Erro ao salvar a compra.';
                    setError(message);
                    toast.error(message);
                  }
                } catch {
                  setError('Erro inesperado de rede ao salvar.');
                  toast.error('Erro inesperado de rede ao salvar.');
                } finally {
                  setIsSaving(false);
                }
              }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
