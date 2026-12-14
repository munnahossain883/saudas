import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { FirestoreAppError } from '../utils/firestoreErrors';
import { classifyErrorCategory, getBengaliErrorMessage } from '../utils/logic';

interface Props {
  children: ReactNode;
  resetKey?: string;
  inline?: boolean;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let displayMessage = 'অ্যাপ্লিকেশন লোড করার সময় একটি অনপেক্ষিত সমস্যা হয়েছে।';
    if (error instanceof FirestoreAppError) {
      displayMessage = error.message;
    } else {
      try {
        const parsed = JSON.parse(error.message);
        if (parsed && parsed.operationType) {
          displayMessage = getBengaliErrorMessage(classifyErrorCategory(parsed.error || error));
        }
      } catch {
        const category = classifyErrorCategory(error);
        if (category !== 'unknown') {
          displayMessage = getBengaliErrorMessage(category);
        } else if (error.message && error.message.length < 180) {
          displayMessage = error.message;
        }
      }
    }
    return { hasError: true, errorMessage: displayMessage };
  }

  public componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      const card = (
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm space-y-4 mx-auto">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 text-red-600 flex items-center justify-center">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">এই অংশটি লোড করতে সমস্যা হয়েছে</h1>
          <p className="text-sm text-slate-600 leading-relaxed">{this.state.errorMessage}</p>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              আবার চেষ্টা করুন
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition cursor-pointer"
            >
              পৃষ্ঠা রিলোড করুন
            </button>
          </div>
        </div>
      );

      if (this.props.inline) {
        return <div className="py-12 px-4">{card}</div>;
      }

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          {card}
        </div>
      );
    }
    return this.props.children;
  }
}
